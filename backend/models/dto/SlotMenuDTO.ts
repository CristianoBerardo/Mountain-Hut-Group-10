import { MenuDTO } from "./MenuDTO";

export interface SlotMenuDTO {
  id: string;
  meal_slot_id: string;
  menu: MenuDTO;
  assigned_at: string;
}
