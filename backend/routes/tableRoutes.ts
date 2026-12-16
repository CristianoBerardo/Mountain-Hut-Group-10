import { Router } from "express";
import { TableController } from "../controllers/tableController";
import { authenticateToken } from "../middleware/authenticateToken";
import { authorizeRole } from "../middleware/authorizeRole";
import { STAFF_ROLES } from "../utils/authorization";

const router = Router();
const tableController = new TableController();

router.get(
  "/",
  authenticateToken,
  authorizeRole(...STAFF_ROLES),
  tableController.getTables.bind(tableController),
);
router.get(
  "/:id",
  authenticateToken,
  authorizeRole(...STAFF_ROLES),
  tableController.getTableById.bind(tableController),
);
router.get(
  "/number/:table_number",
  authenticateToken,
  authorizeRole(...STAFF_ROLES),
  tableController.getTableByTableNumber.bind(tableController),
);
router.patch(
  "/:id/reset",
  authenticateToken,
  authorizeRole(...STAFF_ROLES),
  tableController.resetTableOccupancy.bind(tableController),
);

router.post(
  "/",
  authenticateToken,
  authorizeRole(...STAFF_ROLES),
  tableController.createTable.bind(tableController),
);

router.patch(
  "/:id",
  authenticateToken,
  authorizeRole(...STAFF_ROLES),
  tableController.updateTable.bind(tableController),
);

router.delete(
  "/:id",
  authenticateToken,
  authorizeRole(...STAFF_ROLES),
  tableController.deleteTable.bind(tableController),
);

export default router;
