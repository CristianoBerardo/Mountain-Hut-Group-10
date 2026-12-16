import { Router } from "express";
import { ReservationController } from "../controllers/reservationController";
import { authenticateToken } from "../middleware/authenticateToken";
import { authorizeRole } from "../middleware/authorizeRole";
import { UserRole } from "../types/UserRole";
import { STAFF_ROLES } from "../utils/authorization";

const router = Router();
const reservationController = new ReservationController();

router.get(
  "/",
  authenticateToken,
  authorizeRole(...STAFF_ROLES),
  reservationController.getReservations.bind(reservationController),
);
router.get(
  "/hiker/:hikerId",
  authenticateToken,
  authorizeRole(UserRole.HIKER, ...STAFF_ROLES),
  reservationController.getReservationsByHikerId.bind(reservationController),
);

router.get(
  "/:id",
  authenticateToken,
  authorizeRole(UserRole.HIKER, ...STAFF_ROLES),
  reservationController.getReservationById.bind(reservationController),
);

router.post(
  "/",
  authenticateToken,
  authorizeRole(UserRole.HIKER, ...STAFF_ROLES),
  reservationController.createReservationV2.bind(reservationController),
);

router.patch(
  "/:id",
  authenticateToken,
  authorizeRole(UserRole.HIKER, ...STAFF_ROLES),
  reservationController.updateReservation.bind(reservationController),
);

router.post(
  "/:id/cancel",
  authenticateToken,
  authorizeRole(UserRole.HIKER, ...STAFF_ROLES),
  reservationController.cancelReservation.bind(reservationController),
);

export default router;
