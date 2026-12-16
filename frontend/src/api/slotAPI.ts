import type {
    AvailableSlotDTO,
    CheckAvailabilityRequestDTO,
    CheckAvailabilityResponseDTO,
    CreateMealSlotDTO,
    MealSlotDTO,
    MealSlotDetailsDTO,
    RepeatWeeklyScheduleRequestDTO,
    RepeatWeeklyScheduleResponseDTO,
} from "../dto/SlotDTO";
import { ApiError, requestJSON } from "./request";

export function getSlots(): Promise<MealSlotDTO[]> {
    return requestJSON<MealSlotDTO[]>("/slots");
}

export function getUpcomingSlots(): Promise<MealSlotDTO[]> {
    return requestJSON<MealSlotDTO[]>("/slots/upcoming");
}

/**
 * Slots that have at least one table, with their seat availability.
 * The backend answers 404 when there are none: treated as an empty list.
 */
export async function getAvailableSlots(): Promise<AvailableSlotDTO[]> {
    try {
        return await requestJSON<AvailableSlotDTO[]>("/slots/available");
    } catch (err) {
        if (err instanceof ApiError && err.status === 404) return [];
        throw err;
    }
}

export function checkTableAvailability(
    request: CheckAvailabilityRequestDTO,
): Promise<CheckAvailabilityResponseDTO> {
    const query = new URLSearchParams({
        date: request.date,
        time: request.time,
        party_size: String(request.party_size),
    });

    return requestJSON<CheckAvailabilityResponseDTO>(
        `/slots/availability?${query.toString()}`,
    );
}

export function getSlotDetails(slotId: string): Promise<MealSlotDetailsDTO> {
    return requestJSON<MealSlotDetailsDTO>(`/slots/${slotId}/details`);
}

export function createSlot(body: CreateMealSlotDTO): Promise<MealSlotDTO> {
    return requestJSON<MealSlotDTO>("/slots", "POST", body);
}

export function deleteSlot(slotId: string): Promise<{ message: string }> {
    return requestJSON(`/slots/${slotId}`, "DELETE");
}

export function addTableToSlot(slotId: string, diningTableId: string): Promise<unknown> {
    return requestJSON(`/slots/${slotId}/tables`, "POST", {
        dining_table_id: diningTableId,
    });
}

export function removeTableFromSlot(slotId: string, diningTableId: string): Promise<unknown> {
    return requestJSON(`/slots/${slotId}/tables/${diningTableId}`, "DELETE");
}

export function repeatWeeklySchedule(
    body: RepeatWeeklyScheduleRequestDTO,
): Promise<RepeatWeeklyScheduleResponseDTO> {
    return requestJSON<RepeatWeeklyScheduleResponseDTO>("/slots/repeat-week", "POST", body);
}
