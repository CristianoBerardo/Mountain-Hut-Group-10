import { Router } from "express";
import { authenticateToken } from "../middleware/authenticateToken";
import { authorizeRole } from "../middleware/authorizeRole";
import { STAFF_ROLES } from "../utils/authorization";
import { UserController } from "../controllers/userController";

const router = Router();

const userController = new UserController();

router.get(
  "/",
  authenticateToken,
  authorizeRole(...STAFF_ROLES),
  userController.getUsers.bind(userController),
);


router.get(
  "/search",
  authenticateToken,
  authorizeRole(...STAFF_ROLES),
  userController.searchHikers.bind(userController),
);

router.post(
  "/hiker",
  authenticateToken,
  authorizeRole(...STAFF_ROLES),
  userController.createHikerByEmployee.bind(userController),
);

router.get(
  "/:firebase_uid",
  userController.getUserByFirebaseUid.bind(userController),
);

export default router;
