import type { AvailableSlotDTO, MealSlotDTO } from "../dto/SlotDTO";

// ---------- Slot management (MH-02) ----------

/** 'HH:MM:SS' | 'HH:MM' -> 'HH:MM' */
export function formatTime(time: string): string {
    return time.slice(0, 5);
}

/** Normalises a backend date ('YYYY-MM-DD' or ISO timestamp) to 'YYYY-MM-DD'. */
export function toDateKey(date: string): string {
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
    return localDateKey(new Date(date));
}

/** 'YYYY-MM-DD' -> e.g. 'Tue 10 Nov 2026' */
export function formatDate(dateKey: string): string {
    const [y, m, d] = dateKey.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("en-GB", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
    });
}

export function localDateKey(date: Date): string {
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const dd = String(date.getDate()).padStart(2, "0");
    return `${date.getFullYear()}-${mm}-${dd}`;
}

// ---------- Weekly schedule helpers (MH-09) ----------

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function toUtcMs(dateKey: string): number {
    const [year, month, day] = dateKey.split("-").map(Number);
    return Date.UTC(year, month - 1, day);
}

/** Add `days` to a 'YYYY-MM-DD' date key without local timezone / DST shifts. */
export function addDaysToDateKey(dateKey: string, days: number): string {
    return new Date(toUtcMs(dateKey) + days * MS_PER_DAY).toISOString().slice(0, 10);
}

/** Return the Monday ('YYYY-MM-DD') of the ISO week containing `dateKey`. */
export function getWeekStart(dateKey: string): string {
    const utcDate = new Date(toUtcMs(dateKey));
    const dayOfWeek = utcDate.getUTCDay(); // 0 = Sun, 1 = Mon, ...
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    return addDaysToDateKey(dateKey, diffToMonday);
}

/** Format a 7-day week starting at `weekStartKey`, e.g. 'Mon 14 Dec – Sun 20 Dec 2026'. */
export function formatWeekRange(weekStartKey: string): string {
    const weekEndKey = addDaysToDateKey(weekStartKey, 6);
    const [sy, sm, sd] = weekStartKey.split("-").map(Number);
    const [ey, em, ed] = weekEndKey.split("-").map(Number);
    const startLabel = new Date(sy, sm - 1, sd).toLocaleDateString("en-GB", {
        weekday: "short",
        day: "numeric",
        month: "short",
    });
    const endLabel = new Date(ey, em - 1, ed).toLocaleDateString("en-GB", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
    });
    return `${startLabel} – ${endLabel}`;
}

/** Return all slots falling inside the 7-day week starting on `weekStartKey`, sorted chronologically. */
export function getSlotsInWeek(slots: MealSlotDTO[], weekStartKey: string): MealSlotDTO[] {
    const weekEndKey = addDaysToDateKey(weekStartKey, 6);
    return slots
        .filter((slot) => {
            const key = toDateKey(slot.date);
            return key >= weekStartKey && key <= weekEndKey;
        })
        .sort((a, b) =>
            `${toDateKey(a.date)} ${a.starts_at}`.localeCompare(`${toDateKey(b.date)} ${b.starts_at}`),
        );
}

export interface SourceWeekOption {
    weekStart: string;
    label: string;
    slots: MealSlotDTO[];
}

/** Group existing slots by ISO week (Monday–Sunday) for the source-week selector. */
export function getAvailableSourceWeeks(slots: MealSlotDTO[]): SourceWeekOption[] {
    const grouped = new Map<string, MealSlotDTO[]>();
    for (const slot of slots) {
        const weekStart = getWeekStart(toDateKey(slot.date));
        grouped.set(weekStart, [...(grouped.get(weekStart) ?? []), slot]);
    }
    return [...grouped.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([weekStart, weekSlots]) => ({
            weekStart,
            label: formatWeekRange(weekStart),
            slots: weekSlots.sort((a, b) =>
                `${toDateKey(a.date)} ${a.starts_at}`.localeCompare(
                    `${toDateKey(b.date)} ${b.starts_at}`,
                ),
            ),
        }));
}

// ---------- Booking (MH-01) ----------

// A hiker can book up to this many hours before the meal starts
export const BOOKING_NOTICE_HOURS = 2;

export function slotStart(slot: AvailableSlotDTO): Date {
    return new Date(`${slot.date}T${slot.starts_at.slice(0, 5)}`);
}

export function isBookable(slot: AvailableSlotDTO, now: Date = new Date()): boolean {
    return slotStart(slot).getTime() - now.getTime() >= BOOKING_NOTICE_HOURS * 60 * 60 * 1000;
}

export function isEmployeeBookable(
  slot: AvailableSlotDTO,
  now: Date = new Date(),
): boolean {
  return slotStart(slot).getTime() > now.getTime();
}

export function formatDay(day: string): string {
    return new Date(`${day}T00:00`).toLocaleDateString("en-GB", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric"
    });
}

export function formatTimeRange(slot: AvailableSlotDTO): string {
    return `${slot.starts_at.slice(0, 5)} – ${slot.ends_at.slice(0, 5)}`;
}
