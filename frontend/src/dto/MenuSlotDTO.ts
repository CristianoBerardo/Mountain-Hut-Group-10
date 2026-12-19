import type { MenuDTO } from "./MenuDTO";

export interface SlotMenuDTO {
  id: string;
  meal_slot_id: string;
  menu: MenuDTO;
  assigned_at: string;
}

export type UpdateSlotMenuDTO =
  | { menu_id: string; content?: never }
  | { content: string; menu_id?: never };
