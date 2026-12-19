import { Router } from "express";
import { SlotsController } from "../controllers/slotsController";
import { SlotsMenuController } from "../controllers/slotsMenuController";
import { SlotsTableController } from "../controllers/slotsTableController";
import { authenticateToken } from "../middleware/authenticateToken";
import { authorizeRole } from "../middleware/authorizeRole";
import { UserRole } from "../types/UserRole";
import { STAFF_ROLES } from "../utils/authorization";

const router = Router();
const slotsController = new SlotsController();
const slotsTableController = new SlotsTableController();
const slotsMenuController = new SlotsMenuController();

router.get(
  "/availability",
  slotsTableController.checkAvailability.bind(slotsTableController),
);
router.get(
  "/",
  authenticateToken,
  authorizeRole(...STAFF_ROLES),
  slotsController.getMealSlots.bind(slotsController),
);
// Register static paths before /:id and preserve the controller context.
router.get(
  "/upcoming",
  authenticateToken,
  authorizeRole(...STAFF_ROLES),
  slotsController.getUpcomingMealSlots.bind(slotsController),
);
router.get(
  "/available",
  authenticateToken,
  authorizeRole(UserRole.HIKER, ...STAFF_ROLES),
  slotsTableController.getAvailableSlot.bind(slotsTableController),
);

router.get(
  "/:id",
  authenticateToken,
  authorizeRole(...STAFF_ROLES),
  slotsController.getMealSlotById.bind(slotsController),
);
router.get(
  "/:id/details",
  authenticateToken,
  authorizeRole(...STAFF_ROLES),
  slotsController.getMealSlotDetails.bind(slotsController),
);

// Used by the employee
router.post(
  "/",
  authenticateToken,
  authorizeRole(...STAFF_ROLES),
  slotsController.createMealSlot.bind(slotsController),
);

// Register static paths before /:id
router.post(
  "/repeat-week",
  authenticateToken,
  authorizeRole(UserRole.EMPLOYEE, UserRole.WARDEN),
  slotsController.repeatWeeklySchedule.bind(slotsController),
);

router.post(
  "/:id/tables",
  authenticateToken,
  authorizeRole(...STAFF_ROLES),
  slotsController.addTableToSlot.bind(slotsController),
);

router.delete(
  "/:id",
  authenticateToken,
  authorizeRole(...STAFF_ROLES),
  slotsController.deleteMealSlot.bind(slotsController),
);
router.delete(
  "/:id/tables/:tableId",
  authenticateToken,
  authorizeRole(...STAFF_ROLES),
  slotsController.removeTableFromSlot.bind(slotsController),
);

// Retrieve the menu assigned to the slot
router.get(
  "/:id/menu",
  authenticateToken,
  slotsMenuController.getSlotMenu.bind(slotsMenuController),
);

// Assign a menu to a slot id
router.post(
  "/:id/menu",
  authenticateToken,
  authorizeRole(...STAFF_ROLES),
  slotsMenuController.assignMenuToSlot.bind(slotsMenuController),
);

// Modify the menu for the slot
router.patch(
  "/:id/menu",
  authenticateToken,
  authorizeRole(...STAFF_ROLES),
  slotsMenuController.updateSlotMenu.bind(slotsMenuController),
);

// Delete the menu from a slot
router.delete(
  "/:id/menu",
  authenticateToken,
  authorizeRole(...STAFF_ROLES),
  slotsMenuController.removeMenuFromSlot.bind(slotsMenuController),
);

export default router;
