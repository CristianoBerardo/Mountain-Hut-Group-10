import { InsufficientPermissionsError } from "../errors/AppError";
import { UserRole } from "../types/UserRole";

export const STAFF_ROLES: readonly UserRole[] = [
  UserRole.EMPLOYEE,
  UserRole.WARDEN,
];

export function isStaffRole(role: UserRole): boolean {
  return STAFF_ROLES.includes(role);
}

export function assertCanAccessReservation(
  hiker_id: string,
  authenticated_user_id: string,
  role: UserRole,
): void {
  // Non-staff users (e.g. HIKER) can only work on their own reservations.
  if (!isStaffRole(role) && hiker_id !== authenticated_user_id) {
    throw new InsufficientPermissionsError(
      "Only the hiker who owns this reservation can modify it.",
    );
  }
}
