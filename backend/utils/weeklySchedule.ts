import { InvalidRequestError } from "../errors/AppError";
import { DAYS_IN_WEEK, MS_PER_DAY, parseUtcDateMs } from "./dateUtils";

export function weeksOverlap(weekStartA: string, weekStartB: string): boolean {
    const diffDays =
        Math.abs(parseUtcDateMs(weekStartA) - parseUtcDateMs(weekStartB)) /
        MS_PER_DAY;
    return diffDays < DAYS_IN_WEEK;
}

export function validateWeeklyRepeatInputs(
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