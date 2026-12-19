export const MS_PER_DAY = 24 * 60 * 60 * 1000;
export const DAYS_IN_WEEK = 7;

export function parseUtcDateMs(isoDate: string): number {
    const [year, month, day] = isoDate.split("-").map(Number);
    return Date.UTC(year, month - 1, day);
}

export function addDays(isoDate: string, days: number): string {
    const date = new Date(parseUtcDateMs(isoDate) + days * MS_PER_DAY);
    return date.toISOString().slice(0, 10);
}