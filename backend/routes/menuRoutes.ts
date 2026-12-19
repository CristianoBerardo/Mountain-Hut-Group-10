import { Router } from "express";
import { MenuController } from "../controllers/menuController";
import { authenticateToken } from "../middleware/authenticateToken";
import { authorizeRole } from "../middleware/authorizeRole";
import { STAFF_ROLES } from "../utils/authorization";

const router = Router();
const menuController = new MenuController();

// Bind class handlers so Express preserves the controller instance.
// List of all defined menus
router.get(
  "/",
  authenticateToken,
  authorizeRole(...STAFF_ROLES),
  menuController.getMenus.bind(menuController),
);

// Create a menu
router.post(
  "/",
  authenticateToken,
  authorizeRole(...STAFF_ROLES),
  menuController.createMenu.bind(menuController),
);

export default router;
