import { MealReservationStatus } from "../../types/MealReservationStatus";
import { ReservationAllergensDTO } from "./ReservationAllergensDTO";

export interface MealReservationDTO {
  id: string;
  hiker_id: string;
  /**
   * @deprecated: use table meal_slot to retreave starts_at
   */
  starts_at: string;
  /**
   * @deprecated: use table meal_slot to retreave ends_at
   */
  ends_at: string;
  meal_slot_id: string;
  party_size: number;
  status: MealReservationStatus;
  allergens: ReservationAllergensDTO[];
  preferences: string | null;
  created_at: string;
}
