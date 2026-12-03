// POST /api/v1/reservations
export interface CreateReservationDTO {
  hiker_id: string;
  meal_slot_id: string;
  party_size: number;
  preferences?: string;
  allergens?: AllergenGroupDTO[];
  preferences?: string;
  allergens?: AllergenGroupDTO[];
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
  preferences?: string;
  allergens?: AllergenGroupDTO[];
  preferences?: string;
  allergens?: AllergenGroupDTO[];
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

export const AllergenType = {
  GLUTEN_CEREALS: "GLUTEN_CEREALS",
  CRUSTACEANS: "CRUSTACEANS",
  EGGS: "EGGS",
  FISH: "FISH",
  PEANUTS: "PEANUTS",
  SOYBEANS: "SOYBEANS",
  MILK: "MILK",
  TREE_NUTS: "TREE_NUTS",
  CELERY: "CELERY",
  MUSTARD: "MUSTARD",
  SESAME: "SESAME",
  SULPHITES: "SULPHITES",
  LUPIN: "LUPIN",
  MOLLUSCS: "MOLLUSCS",
} as const;

export type AllergenType = (typeof AllergenType)[keyof typeof AllergenType];

export const ALLERGEN_LABELS: Record<AllergenType, string> = {
  [AllergenType.GLUTEN_CEREALS]: "Gluten / Cereals",
  [AllergenType.CRUSTACEANS]: "Crustaceans",
  [AllergenType.EGGS]: "Eggs",
  [AllergenType.FISH]: "Fish",
  [AllergenType.PEANUTS]: "Peanuts",
  [AllergenType.SOYBEANS]: "Soybeans",
  [AllergenType.MILK]: "Milk / Dairy",
  [AllergenType.TREE_NUTS]: "Tree Nuts",
  [AllergenType.CELERY]: "Celery",
  [AllergenType.MUSTARD]: "Mustard",
  [AllergenType.SESAME]: "Sesame",
  [AllergenType.SULPHITES]: "Sulphites",
  [AllergenType.LUPIN]: "Lupin",
  [AllergenType.MOLLUSCS]: "Molluscs",
};

export interface AllergenGroupDTO {
  people_count: number;
  allergens: AllergenType[];
}

export interface UpdateReservationDTO {
  meal_slot_id?: string;
  party_size?: number;
  allergens?: AllergenGroupDTO[];
  preferences?: string;
}

export interface UpdateReservationResponseDTO {
  reservation: ReservationDTO;
  tables: AssignedTableDTO[];
}
