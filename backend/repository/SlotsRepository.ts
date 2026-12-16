import { PoolClient } from "pg";
import { pool } from "../connections/PostgreSQL/database";
import {
  ConflictError,
  InvalidRequestError,
  NotFoundError,
} from "../errors/AppError";
import { AvailableDiningTableDTO } from "../models/dto/AvailableTableSlotDTO";
import {
  MealSlotDTO,
  RepeatWeeklyScheduleDTO,
  RepeatWeeklyScheduleResponseDTO,
} from "../models/dto/MealSlotDTO";
import { isoDateArray, isoDateString } from "../utils/requestValidation";
import { throwRepositoryError } from "./utils/repositoryErrors";

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const DAYS_IN_WEEK = 7;

type SourceSlotRow = {
  id: string;
  date: string;
  starts_at: string;
  ends_at: string;
  table_ids: string[];
};

function parseUtcDateMs(isoDate: string): number {
  const [year, month, day] = isoDate.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

function addDays(isoDate: string, days: number): string {
  const date = new Date(parseUtcDateMs(isoDate) + days * MS_PER_DAY);
  return date.toISOString().slice(0, 10);
}

function weeksOverlap(weekStartA: string, weekStartB: string): boolean {
  const diffDays =
    Math.abs(parseUtcDateMs(weekStartA) - parseUtcDateMs(weekStartB)) /
    MS_PER_DAY;
  return diffDays < DAYS_IN_WEEK;
}

function validateWeeklyRepeatInputs(
  sourceWeekStart: string,
  targetWeekStarts: string[],
): void {
  for (let i = 0; i < targetWeekStarts.length; i++) {
    if (weeksOverlap(sourceWeekStart, targetWeekStarts[i])) {
      throw new InvalidRequestError(
        "Target week cannot overlap the source week",
      );
    }
    for (let j = i + 1; j < targetWeekStarts.length; j++) {
      if (weeksOverlap(targetWeekStarts[i], targetWeekStarts[j])) {
        throw new InvalidRequestError(
          "Target weeks must not overlap or contain duplicates",
        );
      }
    }
  }
}

export class SlotsRepository {
  /** List meal slots in creation order. */
  public async getMealSlots(): Promise<MealSlotDTO[]> {
    try {
      const result = await pool.query(
        `SELECT * FROM meal_slot ORDER BY created_at ASC`,
      );
      return result.rows;
    } catch (error) {
      return throwRepositoryError(
        error,
        "Unable to retrieve meal slots.",
        "Slot already exists",
      );
    }
  }
  /** List meal slots from today onwards in creation order. */
  public async getUpcomingMealSlots(): Promise<MealSlotDTO[]> {
    try {
      const result = await pool.query(
        `SELECT * FROM meal_slot WHERE date >= CURRENT_DATE ORDER BY created_at ASC`,
      );
      return result.rows;
    } catch (error) {
      return throwRepositoryError(
        error,
        "Unable to retrieve upcoming meal slots.",
        "Slot already exists",
      );
    }
  }
  /** Retrieve a meal slot by its database ID. */
  public async getMealSlotById(slotId: string): Promise<MealSlotDTO> {
    try {
      const result = await pool.query(`SELECT * FROM meal_slot WHERE id = $1`, [
        slotId,
      ]);
      if (result.rows.length === 0) {
        throw new NotFoundError("Slot not found");
      }
      return result.rows[0];
    } catch (error) {
      return throwRepositoryError(
        error,
        "Unable to retrieve the meal slot.",
        "Slot already exists",
      );
    }
  }
  /** Retrieve a slot and its table capacities and confirmed bookings. */
  public async getMealSlotDetails(
    slotId: string,
  ): Promise<{ slot: MealSlotDTO; tables: AvailableDiningTableDTO[] }> {
    try {
      const slotResult = await pool.query(
        `SELECT * FROM meal_slot WHERE id = $1`,
        [slotId],
      );
      if (slotResult.rows.length === 0) {
        throw new NotFoundError("Slot not found");
      }
      const tablesResult = await pool.query(
        `SELECT
           dt.id,
           dt.table_number,
           dt.capacity,
           COALESCE(booked.booked_seats, 0)::INT                        AS booked_seats,
           (dt.capacity - COALESCE(booked.booked_seats, 0))::INT        AS available_seats
       FROM slot_table st
       JOIN dining_table dt ON dt.id = st.dining_table_id
       LEFT JOIN (
           SELECT rt.dining_table_id, SUM(rt.seats_assigned)::INT AS booked_seats
           FROM reservation_table rt
           JOIN meal_reservation mr ON mr.id = rt.meal_reservation_id
           WHERE mr.meal_slot_id = $1 AND mr.status = 'CONFIRMED'
           GROUP BY rt.dining_table_id
       ) booked ON booked.dining_table_id = dt.id
       WHERE st.meal_slot_id = $1
       ORDER BY dt.table_number ASC`,
        [slotId],
      );
      return {
        slot: slotResult.rows[0],
        tables: tablesResult.rows,
      };
    } catch (error) {
      return throwRepositoryError(
        error,
        "Unable to retrieve meal slot details.",
        "Slot already exists",
      );
    }
  }
  /** Create a meal slot with its configured date and time range. */
  public async createMealSlot(
    mealSlot: Pick<MealSlotDTO, "date" | "starts_at" | "ends_at">,
  ): Promise<MealSlotDTO> {
    try {
      if (!mealSlot.date || !mealSlot.starts_at || !mealSlot.ends_at) {
        throw new InvalidRequestError(
          "date, starts_at and ends_at are required",
        );
      }
      const result = await pool.query(
        `INSERT INTO meal_slot (date, starts_at, ends_at, created_at)
       VALUES ($1, $2, $3, NOW()) RETURNING *`,
        [mealSlot.date, mealSlot.starts_at, mealSlot.ends_at],
      );
      return result.rows[0];
    } catch (error) {
      return throwRepositoryError(
        error,
        "Unable to create the meal slot.",
        "Slot already exists",
      );
    }
  }
  /** Delete an existing meal slot. */
  public async deleteMealSlot(slotId: string): Promise<{ message: string }> {
    try {
      const result = await pool.query(
        `DELETE FROM meal_slot WHERE id = $1 RETURNING id`,
        [slotId],
      );
      if (result.rowCount === 0) {
        throw new NotFoundError("Slot not found");
      }
      return { message: "Slot deleted successfully" };
    } catch (error) {
      return throwRepositoryError(
        error,
        "Unable to delete the meal slot.",
        "Slot already exists",
      );
    }
  }
  /** Assign an active dining table to a meal slot idempotently. */
  public async addTableToSlot(
    slotId: string,
    dining_table_id: string,
  ): Promise<{
    message: string;
    meal_slot_id: string;
    dining_table_id: string;
  }> {
    if (!dining_table_id) {
      throw new InvalidRequestError("dining_table_id is required");
    }
    try {
      // Verify slot exists
      const slotCheck = await pool.query(
        `SELECT id FROM meal_slot WHERE id = $1`,
        [slotId],
      );
      if (slotCheck.rows.length === 0) {
        throw new NotFoundError("Slot not found");
      }
      // Verify table exists and is active
      const tableCheck = await pool.query(
        `SELECT id FROM dining_table WHERE id = $1 AND is_active = TRUE`,
        [dining_table_id],
      );
      if (tableCheck.rows.length === 0) {
        throw new NotFoundError("Table not found or inactive");
      }
      // Insert (idempotent via ON CONFLICT DO NOTHING)
      await pool.query(
        `INSERT INTO slot_table (meal_slot_id, dining_table_id)
       VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
        [slotId, dining_table_id],
      );
      return {
        message: "Table added to slot",
        meal_slot_id: slotId,
        dining_table_id,
      };
    } catch (error) {
      return throwRepositoryError(
        error,
        "Unable to assign the dining table to the meal slot.",
        "Slot already exists",
      );
    }
  }
  /** Remove a table only when it has no confirmed bookings in the slot. */
  public async removeTableFromSlot(
    slotId: string,
    tableId: string,
  ): Promise<{ message: string }> {
    try {
      // Rejected if active reservations exist for this table on this slot
      const reservationCheck = await pool.query(
        `SELECT rt.meal_reservation_id
       FROM reservation_table rt
       JOIN meal_reservation mr ON mr.id = rt.meal_reservation_id
       WHERE mr.meal_slot_id = $1
         AND rt.dining_table_id = $2
         AND mr.status = 'CONFIRMED'
       LIMIT 1`,
        [slotId, tableId],
      );
      if (reservationCheck.rows.length > 0) {
        throw new ConflictError(
          "Cannot remove table: active reservations exist on this table for this slot",
        );
      }
      const result = await pool.query(
        `DELETE FROM slot_table
       WHERE meal_slot_id = $1 AND dining_table_id = $2
       RETURNING *`,
        [slotId, tableId],
      );
      if (result.rowCount === 0) {
        throw new NotFoundError("Table not associated with this slot");
      }
      return { message: "Table removed from slot" };
    } catch (error) {
      return throwRepositoryError(
        error,
        "Unable to remove the dining table from the meal slot.",
        "Slot already exists",
      );
    }
  }

  /**
   * Replicate a 7-day schedule (slots and active table assignments) across one or more target weeks.
   * Existing slots in a target week are replaced only when none of them have confirmed reservations.
   */
  public async repeatWeeklySchedule({
    source_week_start,
    target_week_starts,
  }: RepeatWeeklyScheduleDTO): Promise<RepeatWeeklyScheduleResponseDTO> {
    const sourceWeekStart = isoDateString(
      source_week_start,
      "source_week_start",
    );
    const targetWeekStarts = isoDateArray(
      target_week_starts,
      "target_week_starts",
    );
    validateWeeklyRepeatInputs(sourceWeekStart, targetWeekStarts);

    let client: PoolClient | undefined;
    let transactionStarted = false;
    try {
      client = await pool.connect();
      await client.query("BEGIN");
      transactionStarted = true;

      // Load all slots in the source week along with their active assigned tables.
      const sourceEnd = addDays(sourceWeekStart, DAYS_IN_WEEK - 1);
      const sourceResult = await client.query<SourceSlotRow>(
        `SELECT
           ms.id,
           ms.date::text      AS date,
           ms.starts_at::text AS starts_at,
           ms.ends_at::text   AS ends_at,
           COALESCE(
             ARRAY_AGG(dt.id ORDER BY dt.table_number ASC) FILTER (WHERE dt.id IS NOT NULL),
             ARRAY[]::uuid[]
           ) AS table_ids
         FROM meal_slot ms
         LEFT JOIN slot_table st ON st.meal_slot_id = ms.id
         LEFT JOIN dining_table dt ON dt.id = st.dining_table_id AND dt.is_active = TRUE
         WHERE ms.date >= $1::date AND ms.date <= $2::date
         GROUP BY ms.id, ms.date, ms.starts_at, ms.ends_at
         ORDER BY ms.date ASC, ms.starts_at ASC`,
        [sourceWeekStart, sourceEnd],
      );
      if (sourceResult.rows.length === 0) {
        throw new NotFoundError("No meal slots found for the source week");
      }
      const sourceSlots = sourceResult.rows;

      // Find and lock any existing slots across all target weeks.
      const rangeClauses = targetWeekStarts.map(
        (_, index) =>
          `(ms.date >= $${index * 2 + 1}::date AND ms.date <= $${index * 2 + 2}::date)`,
      );
      const rangeParams = targetWeekStarts.flatMap((weekStart) => [
        weekStart,
        addDays(weekStart, DAYS_IN_WEEK - 1),
      ]);
      const existingResult = await client.query<{ id: string }>(
        `SELECT ms.id
         FROM meal_slot ms
         WHERE ${rangeClauses.join(" OR ")}
         FOR UPDATE OF ms`,
        rangeParams,
      );
      const existingTargetSlotIds = existingResult.rows.map((row) => row.id);

      if (existingTargetSlotIds.length > 0) {
        // Refuse replacement if any existing target slot has a confirmed reservation.
        const reservationCheck = await client.query<{ id: string }>(
          `SELECT mr.id
           FROM meal_reservation mr
           WHERE mr.meal_slot_id = ANY($1::uuid[])
             AND mr.status = 'CONFIRMED'
           LIMIT 1`,
          [existingTargetSlotIds],
        );
        if (reservationCheck.rows.length > 0) {
          throw new ConflictError(
            "Cannot replace existing schedule: confirmed reservations exist in the target week(s)",
          );
        }

        // Clear any non-confirmed reservation records, table links, and slots in target weeks.
        await client.query(
          `DELETE FROM meal_reservation
           WHERE meal_slot_id = ANY($1::uuid[]) AND status != 'CONFIRMED'`,
          [existingTargetSlotIds],
        );
        await client.query(
          `DELETE FROM slot_table WHERE meal_slot_id = ANY($1::uuid[])`,
          [existingTargetSlotIds],
        );
        await client.query(
          `DELETE FROM meal_slot WHERE id = ANY($1::uuid[])`,
          [existingTargetSlotIds],
        );
      }

      const sourceWeekStartMs = parseUtcDateMs(sourceWeekStart);
      const createdSlots: MealSlotDTO[] = [];

      for (const targetWeekStart of targetWeekStarts) {
        for (const src of sourceSlots) {
          const dayOffset = Math.round(
            (parseUtcDateMs(src.date) - sourceWeekStartMs) / MS_PER_DAY,
          );
          const targetDate = addDays(targetWeekStart, dayOffset);

          const insertedSlot = await client.query<MealSlotDTO>(
            `INSERT INTO meal_slot (date, starts_at, ends_at, created_at)
             VALUES ($1::date, $2::time, $3::time, NOW())
             RETURNING id, date::text AS date, starts_at::text AS starts_at, ends_at::text AS ends_at, created_at`,
            [targetDate, src.starts_at, src.ends_at],
          );
          const createdSlot = insertedSlot.rows[0];

          for (const tableId of src.table_ids) {
            await client.query(
              `INSERT INTO slot_table (meal_slot_id, dining_table_id)
               VALUES ($1, $2)
               ON CONFLICT DO NOTHING`,
              [createdSlot.id, tableId],
            );
          }

          createdSlots.push(createdSlot);
        }
      }

      await client.query("COMMIT");
      transactionStarted = false;

      return {
        source_week_start: sourceWeekStart,
        target_week_starts: targetWeekStarts,
        replaced_slots_count: existingTargetSlotIds.length,
        created_slots: createdSlots,
      };
    } catch (error) {
      if (client && transactionStarted) {
        try {
          await client.query("ROLLBACK");
        } catch (rollbackError) {
          console.error(
            "Failed to roll back the weekly schedule transaction:",
            rollbackError,
          );
        }
      }
      return throwRepositoryError(
        error,
        "Unable to repeat the weekly schedule.",
        "Slot already exists",
      );
    } finally {
      client?.release();
    }
  }
}
