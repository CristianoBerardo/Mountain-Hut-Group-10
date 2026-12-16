import type {
  CreateReservationDTO,
  CreateReservationResponseDTO,
  ReservationDTO,
  UpdateReservationDTO,
  UpdateReservationResponseDTO,
} from "../dto/ReservationDTO";
import { requestJSON } from "./request";

export async function createReservation(
  reservation: CreateReservationDTO,
): Promise<CreateReservationResponseDTO> {
  return requestJSON<CreateReservationResponseDTO>(
    "/reservations",
    "POST",
    reservation,
  );
}

export function getReservationsByHiker(
  hikerId: string,
): Promise<ReservationDTO[]> {
  return requestJSON<ReservationDTO[]>(
    `/reservations/hiker/${encodeURIComponent(hikerId)}`,
  );
}

export function updateReservation(
  reservationId: string,
  update: UpdateReservationDTO,
): Promise<UpdateReservationResponseDTO> {
  return requestJSON<UpdateReservationResponseDTO>(
    `/reservations/${encodeURIComponent(reservationId)}`,
    "PATCH",
    update,
  );
}

export function cancelReservation(
  reservationId: string,
): Promise<{ message?: string }> {
  return requestJSON<{ message?: string }>(
    `/reservations/${encodeURIComponent(reservationId)}/cancel`,
    "POST",
  );
}
