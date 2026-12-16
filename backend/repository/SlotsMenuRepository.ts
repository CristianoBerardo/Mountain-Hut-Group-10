import { PoolClient } from "pg";
import { pool } from "../connections/PostgreSQL/database";
import { ConflictError, NotFoundError } from "../errors/AppError";
import { MenuDTO } from "../models/dto/MenuDTO";
import { SlotMenuDTO, UpdateSlotMenuDTO } from "../models/dto/SlotMenuDTO";
import { throwRepositoryError } from "./utils/repositoryErrors";

export class SlotsMenuRepository {
  // Get the menu associated to the meal slot
  // If no menu is associated, return an errror
  async getSlotMenu(meal_slot_id: string): Promise<MenuDTO> {
    try {
      const result = await pool.query<MenuDTO>(
        `SELECT m.id, m.content, m.created_at
            FROM menu m
            JOIN meal_slot_menu msm ON m.id = msm.menu_id
            WHERE msm.meal_slot_id = $1`,
        [meal_slot_id],
      );
      if (result.rows.length === 0) {
        throw new NotFoundError("No menu assigned to this slot.");
      }

      return result.rows[0] as MenuDTO;
    } catch (error) {
      return throwRepositoryError(
        error,
        "Unable to retrieve the menu assigned to this slot.",
      );
    }
  }

  // Assign an existing menu to a future slot without changing the menu itself
  async assignMenuToSlot(
    menu_id: string,
    meal_slot_id: string,
  ): Promise<SlotMenuDTO> {
    let client: PoolClient | undefined;
    let transactionStarted = false;

    try {
      client = await pool.connect();
      await client.query("BEGIN");
      transactionStarted = true;

      // Lock the slot so concurrent assignments and slot changes are serialized
      const slotResult = await client.query<{
        id: string;
        date: string;
        starts_at: string;
      }>(
        `SELECT id, date::text AS date, starts_at::text AS starts_at
         FROM meal_slot
         WHERE id = $1
         FOR UPDATE`,
        [meal_slot_id],
      );
      if (slotResult.rows.length === 0) {
        throw new NotFoundError("Slot not found.");
      }

      // Keep the existing menu available until the assignment is committed
      const menuResult = await client.query<MenuDTO>(
        `SELECT id, content, created_at
         FROM menu
         WHERE id = $1
         FOR KEY SHARE`,
        [menu_id],
      );
      if (menuResult.rows.length === 0) {
        throw new NotFoundError("Menu not found.");
      }

      // Check the UTC start time after both locks have been acquired
      const slot = slotResult.rows[0];
      const slotStartsAt = Date.parse(`${slot.date}T${slot.starts_at}Z`);
      if (slotStartsAt <= Date.now()) {
        throw new ConflictError(
          "Cannot assign a menu to a slot that has started.",
        );
      }

      // The unique constraint on meal_slot_id rejects an existing assignment
      const assignmentResult = await client.query<Omit<SlotMenuDTO, "menu">>(
        `INSERT INTO meal_slot_menu (meal_slot_id, menu_id)
         VALUES ($1, $2)
         RETURNING id, meal_slot_id, assigned_at`,
        [meal_slot_id, menu_id],
      );
      const assignment: SlotMenuDTO = {
        ...assignmentResult.rows[0],
        menu: menuResult.rows[0],
      };

      await client.query("COMMIT");
      transactionStarted = false;
      return assignment;
    } catch (error) {
      if (client && transactionStarted) {
        try {
          await client.query("ROLLBACK");
        } catch (rollbackError) {
          console.error(
            "Failed to roll back the menu assignment transaction:",
            rollbackError,
          );
          // Discard the connection if rollback fails
          client.release(true);
          client = undefined;
        }
      }
      return throwRepositoryError(
        error,
        "Unable to assign the menu to the slot.",
        "A menu is already assigned to this slot.",
      );
    } finally {
      // Always return the connection to the pool after the transaction ends
      client?.release();
    }
  }

  // Replace the slot association and optionally create a menu in one transaction
  async updateSlotMenu(
    update: UpdateSlotMenuDTO,
    meal_slot_id: string,
  ): Promise<SlotMenuDTO> {
    let client: PoolClient | undefined;
    let transactionStarted = false;

    try {
      client = await pool.connect();
      await client.query("BEGIN");
      transactionStarted = true;

      // Lock the slot before its association to match the other menu operations
      const slotResult = await client.query<{
        id: string;
        date: string;
        starts_at: string;
      }>(
        `SELECT id, date::text AS date, starts_at::text AS starts_at
         FROM meal_slot
         WHERE id = $1
         FOR UPDATE`,
        [meal_slot_id],
      );
      if (slotResult.rows.length === 0) {
        throw new NotFoundError("Slot not found.");
      }

      const existingResult = await client.query<{ id: string }>(
        `SELECT id
         FROM meal_slot_menu
         WHERE meal_slot_id = $1
         FOR UPDATE`,
        [meal_slot_id],
      );
      if (existingResult.rows.length === 0) {
        throw new NotFoundError("No menu assigned to this slot.");
      }

      let selectedMenu: MenuDTO | undefined;
      if (update.menu_id !== undefined) {
        // Keep a reused menu available until its new association is committed
        const menuResult = await client.query<MenuDTO>(
          `SELECT id, content, created_at
           FROM menu
           WHERE id = $1
           FOR KEY SHARE`,
          [update.menu_id],
        );
        if (menuResult.rows.length === 0) {
          throw new NotFoundError("Menu not found.");
        }
        selectedMenu = menuResult.rows[0];
      }

      const slot = slotResult.rows[0];
      const ensureSlotIsFuture = () => {
        if (Date.parse(`${slot.date}T${slot.starts_at}Z`) <= Date.now()) {
          throw new ConflictError(
            "Cannot update the menu for a slot that has started.",
          );
        }
      };
      ensureSlotIsFuture();

      // Remove only the selected association and preserve the original menu
      await client.query(`DELETE FROM meal_slot_menu WHERE id = $1`, [
        existingResult.rows[0].id,
      ]);

      let menu: MenuDTO;
      if (selectedMenu) {
        menu = selectedMenu;
      } else {
        // Use the same client so a failure also rolls back the new menu
        const createdMenuResult = await client.query<MenuDTO>(
          `INSERT INTO menu (content)
           VALUES ($1)
           RETURNING id, content, created_at`,
          [update.content],
        );
        menu = createdMenuResult.rows[0];
      }

      // Recheck the deadline after preparing the replacement menu
      ensureSlotIsFuture();
      const assignmentResult = await client.query<Omit<SlotMenuDTO, "menu">>(
        `INSERT INTO meal_slot_menu (meal_slot_id, menu_id)
         VALUES ($1, $2)
         RETURNING id, meal_slot_id, assigned_at`,
        [meal_slot_id, menu.id],
      );
      const assignment: SlotMenuDTO = {
        ...assignmentResult.rows[0],
        menu,
      };

      await client.query("COMMIT");
      transactionStarted = false;
      return assignment;
    } catch (error) {
      if (client && transactionStarted) {
        try {
          await client.query("ROLLBACK");
        } catch (rollbackError) {
          console.error(
            "Failed to roll back the menu update transaction:",
            rollbackError,
          );
          // Discard the connection if rollback fails
          client.release(true);
          client = undefined;
        }
      }
      return throwRepositoryError(
        error,
        "Unable to update the menu for the given slot.",
      );
    } finally {
      client?.release();
    }
  }

  // Remove only the selected slot association and keep the reusable menu
  async removeMenuFromSlot(meal_slot_id: string): Promise<void> {
    let client: PoolClient | undefined;
    let transactionStarted = false;

    try {
      client = await pool.connect();
      await client.query("BEGIN");
      transactionStarted = true;

      // Lock the slot before its association to match the other menu operations
      const slotResult = await client.query<{
        id: string;
        date: string;
        starts_at: string;
      }>(
        `SELECT id, date::text AS date, starts_at::text AS starts_at
         FROM meal_slot
         WHERE id = $1
         FOR UPDATE`,
        [meal_slot_id],
      );
      if (slotResult.rows.length === 0) {
        throw new NotFoundError("Slot not found.");
      }

      const existingResult = await client.query<{ id: string }>(
        `SELECT id
         FROM meal_slot_menu
         WHERE meal_slot_id = $1
         FOR UPDATE`,
        [meal_slot_id],
      );
      if (existingResult.rows.length === 0) {
        throw new NotFoundError("No menu assigned to this slot.");
      }

      // An assignment must remain fixed once the slot has started
      const slot = slotResult.rows[0];
      if (Date.parse(`${slot.date}T${slot.starts_at}Z`) <= Date.now()) {
        throw new ConflictError(
          "Cannot remove a menu from a slot that has started.",
        );
      }

      await client.query(`DELETE FROM meal_slot_menu WHERE id = $1`, [
        existingResult.rows[0].id,
      ]);

      await client.query("COMMIT");
      transactionStarted = false;
    } catch (error) {
      if (client && transactionStarted) {
        try {
          await client.query("ROLLBACK");
        } catch (rollbackError) {
          console.error(
            "Failed to roll back the menu removal transaction:",
            rollbackError,
          );
          // Discard the connection if rollback fails
          client.release(true);
          client = undefined;
        }
      }
      return throwRepositoryError(
        error,
        "Unable to remove a menu from the given slot.",
      );
    } finally {
      client?.release();
    }
  }
}
