// POST /api/v1/reservations
export interface CreateReservationDTO {
  hiker_id: string;
  meal_slot_id: string;
  party_size: number;
}

export const RESERVATION_ALLERGENS = [
  "GLUTEN_CEREALS",
  "CRUSTACEANS",
  "EGGS",
  "FISH",
  "PEANUTS",
  "SOYBEANS",
  "MILK",
  "TREE_NUTS",
  "CELERY",
  "MUSTARD",
  "SESAME",
  "SULPHITES",
  "LUPIN",
  "MOLLUSCS",
] as const;

export type ReservationAllergen = (typeof RESERVATION_ALLERGENS)[number];

export interface ReservationAllergenGroupDTO {
  people_count: number;
  allergens: ReservationAllergen[];
}

export interface ReservationDTO {
  id: string;
  hiker_id: string;
  meal_slot_id: string;
  starts_at: string;
  ends_at: string;
  party_size: number;
  status: string;
  created_at: string;
  allergens: ReservationAllergenGroupDTO[];
  preferences: string | null;
}

export interface AssignedTableDTO {
  dining_table_id: string;
  table_number: number;
  seats_assigned: number;
}

export interface CreateReservationResponseDTO {
  reservation: ReservationDTO;
  tables: AssignedTableDTO[];
}

export interface UpdateReservationDTO {
  meal_slot_id: string;
  party_size: number;
  allergens: ReservationAllergenGroupDTO[];
  preferences: string;
}

export interface UpdateReservationResponseDTO {
  reservation: ReservationDTO;
  tables: AssignedTableDTO[];
}
