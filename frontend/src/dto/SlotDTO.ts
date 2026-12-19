export interface MealSlotDTO {
  id: string;
  date: string; // 'YYYY-MM-DD'
  starts_at: string; // 'HH:MM:SS'
  ends_at: string; // 'HH:MM:SS'
  created_at?: string;
}

export interface CreateMealSlotDTO {
  date: string; // 'YYYY-MM-DD'
  starts_at: string; // 'HH:MM'
  ends_at: string; // 'HH:MM'
}

export interface SlotTableDTO {
  id: string;
  table_number: number;
  capacity: number;
  booked_seats: number;
  available_seats: number;
}

// GET /api/v1/slots/:id/details
export interface MealSlotDetailsDTO {
  slot: MealSlotDTO;
  tables: SlotTableDTO[];
}

// GET /api/v1/slots/available (only slots with at least one table)
export interface AvailableSlotDTO {
  meal_slot_id: string;
  date: string; // 'YYYY-MM-DD'
  starts_at: string; // 'HH:MM:SS'
  ends_at: string; // 'HH:MM:SS'
  active_tables_count: number;
  total_capacity: number;
  total_booked: number;
  available_seats: number;
  dining_tables: SlotTableDTO[];
}

export interface CheckAvailabilityRequestDTO {
  date: string; // 'YYYY-MM-DD'
  time: string; // 'HH:mm'
  party_size: number;
}

export interface CheckAvailabilityTableDTO {
  table_id: string;
  table_number: number;
  seats_assigned: number;
}

export interface CheckAvailabilityResponseDTO {
  meal_slot_id: string | null;
  available_times: string[];
  date: string;
  time: string;
  party_size: number;
  available: boolean;
  available_seats: number;
  tables: CheckAvailabilityTableDTO[];
}

// POST /api/v1/slots/repeat-week (MH-09)
export interface RepeatWeeklyScheduleRequestDTO {
  source_week_start: string; // 'YYYY-MM-DD'
  target_week_starts: string[]; // 'YYYY-MM-DD'[]
}

export interface RepeatWeeklyScheduleResponseDTO {
  source_week_start: string;
  target_week_starts: string[];
  replaced_slots_count: number;
  created_slots: MealSlotDTO[];
}
