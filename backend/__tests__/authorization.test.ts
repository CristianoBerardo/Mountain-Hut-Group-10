import { InsufficientPermissionsError } from "../errors/AppError";
import {
  assertCanAccessReservation,
  isStaffRole,
  STAFF_ROLES,
} from "../utils/authorization";
import { UserRole } from "../types/UserRole";

describe("STAFF_ROLES and isStaffRole", () => {
  it("includes EMPLOYEE and WARDEN in STAFF_ROLES", () => {
    expect(STAFF_ROLES).toEqual([UserRole.EMPLOYEE, UserRole.WARDEN]);
  });

  it.each([UserRole.EMPLOYEE, UserRole.WARDEN])(
    "returns true for staff role %s",
    (role) => {
      expect(isStaffRole(role)).toBe(true);
    },
  );

  it.each([UserRole.HIKER, UserRole.USER])(
    "returns false for non-staff role %s",
    (role) => {
      expect(isStaffRole(role)).toBe(false);
    },
  );
});

describe("assertCanAccessReservation", () => {
  it("allows a hiker to access their own reservation", () => {
    expect(() =>
      assertCanAccessReservation("hiker-1", "hiker-1", UserRole.HIKER),
    ).not.toThrow();
  });

  it("rejects a hiker accessing another hiker's reservation", () => {
    expect(() =>
      assertCanAccessReservation("hiker-1", "hiker-2", UserRole.HIKER),
    ).toThrow(InsufficientPermissionsError);
  });

  it.each([UserRole.EMPLOYEE, UserRole.WARDEN])(
    "allows %s to access another hiker's reservation",
    (role) => {
      expect(() =>
        assertCanAccessReservation("hiker-1", "staff-1", role),
      ).not.toThrow();
    },
  );
});
