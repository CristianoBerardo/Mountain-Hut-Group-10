import { ReservationAllergensDTO } from "./ReservationAllergensDTO";

// POST /api/v1/reservations  (US1)
export interface CreateReservationDTO {
  meal_slot_id: string; // which slot to book
  party_size: number; // number of people
  allergens?: ReservationAllergensDTO[]; // list of allergens
  preferences?: string; // reservation preferences
}

// PATCH /api/v1/reservations/:id  (US6)
// All fields are optional: only provided fields are updated.
export interface UpdateReservationDTO {
  meal_slot_id?: string;
  party_size?: number;
  allergens?: ReservationAllergensDTO[];
  preferences?: string;
}

// POST /api/v1/slots  (US2)
export interface CreateSlotDTO {
  date: string; // 'YYYY-MM-DD'
  starts_at: string; // 'HH:MM'
  ends_at: string; // 'HH:MM'
  tables: Array<{
    dining_table_id: string;
    seats_in_meal_slot: number;
  }>;
}

// GET /api/v1/slots response item
export interface SlotAvailabilityDTO {
  meal_slot_id: string;
  date: string;
  starts_at: string;
  ends_at: string;
  total_seats: number;
  booked_seats: number;
  available_seats: number;
}
