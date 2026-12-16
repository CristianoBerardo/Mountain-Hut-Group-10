export interface MealSlotDTO {
  id: string;
  date: string;
  starts_at: string;
  ends_at: string;
  created_at: string;
}

// POST /api/v1/slots/repeat-week  (MH-09)
export interface RepeatWeeklyScheduleDTO {
  source_week_start: string; // 'YYYY-MM-DD'
  target_week_starts: string[]; // one or more 'YYYY-MM-DD' dates
}

export interface RepeatWeeklyScheduleResponseDTO {
  source_week_start: string;
  target_week_starts: string[];
  replaced_slots_count: number;
  created_slots: MealSlotDTO[];
}
