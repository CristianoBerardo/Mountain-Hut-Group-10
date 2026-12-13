import { InsufficientPermissionsError } from "../errors/AppError";
import { assertCanAccessReservation } from "../utils/authorization";
import { UserRole } from "../types/UserRole";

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
