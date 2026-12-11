import { NextFunction, Request, Response } from "express";
import { ReservationRepository } from "../repository/ReservationRepository";
import { UserRepository } from "../repository/UserRepository";
import {
  sendReservationConfirmation,
  sendReservationUpdate,
} from "../services/emailService";
import { UserRole } from "../types/UserRole";
import { assertCanAccessReservation } from "../utils/authorization";
import { InvalidRequestError } from "../errors/AppError";
import {
  optionalString,
  positiveInteger,
  requestObject,
  requiredString,
  reservationAllergens,
} from "../utils/requestValidation";

export class ReservationController {
  private readonly reservationRepository: ReservationRepository;
  private readonly userRepository: UserRepository;

  constructor() {
    this.reservationRepository = new ReservationRepository();
    this.userRepository = new UserRepository();
  }

  /** Validate the HTTP request and delegate to the repository. */
  async getReservations(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const result = await this.reservationRepository.getReservations();
      res.status(200).json(result);
    } catch (error) {
      // Preserve typed errors for the shared HTTP error handler.
      next(error);
    }
  }

  /** Return all reservations belonging to the given hiker. HIKERs may only fetch their own. */
  async getReservationsByHikerId(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const hikerId = requiredString(req.params.hikerId, "hikerId");
      const user = await this.userRepository.getUserByFirebaseUid({
        firebase_uid: res.locals.user.uid,
      });
      assertCanAccessReservation(hikerId, user.id, user.role);
      const result =
        await this.reservationRepository.getReservationsByHikerId(hikerId);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  /** Validate the HTTP request and delegate to the repository. */
  async getReservationById(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const id = requiredString(req.params.id, "id");
      const user = await this.userRepository.getUserByFirebaseUid({
        firebase_uid: res.locals.user.uid,
      });
      const result = await this.reservationRepository.getReservationById(id);
      // check if the reservation can be accessed from the logged in user
      assertCanAccessReservation(result.hiker_id, user.id, user.role);

      res.status(200).json(result);
    } catch (error) {
      // Preserve typed errors for the shared HTTP error handler.
      next(error);
    }
  }

  /** Validate the HTTP request and delegate to the repository. */
  async createReservationV2(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const body = requestObject(req.body);
      const partySize = positiveInteger(body.party_size, "party_size");
      const input = {
        hiker_id: requiredString(body.hiker_id, "hiker_id"),
        meal_slot_id: requiredString(body.meal_slot_id, "meal_slot_id"),
        party_size: partySize,
        allergens: reservationAllergens(body.allergens, partySize),
        preferences: optionalString(body.preferences, "preferences"),
      };

      // check if the reservation can be accessed from the logged in user
      const user = await this.userRepository.getUserByFirebaseUid({
        firebase_uid: res.locals.user.uid,
      });

      assertCanAccessReservation(input.hiker_id, user.id, user.role);

      const isEmployeeBooking =
        user.role === UserRole.EMPLOYEE || user.role === UserRole.WARDEN;
      const result = await this.reservationRepository.createReservation({
        ...input,
        isEmployeeBooking,
      });

      try {
        const hiker = await this.userRepository.getUserById({
          id: input.hiker_id,
        });
        const isTemporaryHiker =
          hiker.firebase_uid.startsWith("temp-") ||
          hiker.email.endsWith("@temporary.local");
        if (hiker.role === UserRole.HIKER && !isTemporaryHiker) {
          await sendReservationConfirmation(hiker.email, {
            hikerName: hiker.name,
            hikerSurname: hiker.surname,
            reservationId: result.reservation.id,
            date: new Date(result.reservation.starts_at)
              .toISOString()
              .slice(0, 10),
            startsAt: new Date(result.reservation.starts_at).toLocaleTimeString(
              "it-IT",
              { hour: "2-digit", minute: "2-digit", timeZone: "UTC" },
            ),
            endsAt: new Date(result.reservation.ends_at).toLocaleTimeString(
              "it-IT",
              { hour: "2-digit", minute: "2-digit", timeZone: "UTC" },
            ),
            partySize: result.reservation.party_size,
            tables: result.tables.map((t) => ({
              tableNumber: t.table_number,
              seatsAssigned: t.seats_assigned,
            })),
          });
        }
      } catch (emailError) {
        console.error(
          "Reservation created, but failed to send email:",
          emailError,
        );
      }
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  }

  /** Validate the HTTP request and delegate to the repository. */
  async updateReservation(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const id = requiredString(req.params.id, "id");
      const body = requestObject(req.body);

      // All fields are optional — only validate when present
      const mealSlotId =
        body.meal_slot_id !== undefined
          ? requiredString(body.meal_slot_id, "meal_slot_id")
          : undefined;
      const partySize =
        body.party_size !== undefined
          ? positiveInteger(body.party_size, "party_size")
          : undefined;
      // If party_size is provided, validate allergens upfront before hitting the DB.
      // When party_size is omitted, validate against reservation.party_size once fetched.
      let allergens =
        partySize !== undefined
          ? reservationAllergens(body.allergens, partySize)
          : undefined;
      const preferences = optionalString(body.preferences, "preferences");

      if (
        mealSlotId === undefined &&
        partySize === undefined &&
        body.allergens === undefined &&
        body.preferences === undefined
      ) {
        throw new InvalidRequestError(
          "At least one field to update must be provided (meal_slot_id, party_size, allergens, preferences)",
        );
      }

      const user = await this.userRepository.getUserByFirebaseUid({
        firebase_uid: res.locals.user.uid,
      });
      const reservation =
        await this.reservationRepository.getReservationById(id);
      assertCanAccessReservation(reservation.hiker_id, user.id, user.role);

      if (partySize === undefined) {
        allergens = reservationAllergens(
          body.allergens,
          reservation.party_size,
        );
      }

      const result = await this.reservationRepository.updateReservation(id, {
        meal_slot_id: mealSlotId,
        party_size: partySize,
        allergens,
        preferences,
      });

      // Send update email — failure must NOT fail the HTTP request
      try {
        const hiker = await this.userRepository.getUserById({
          id: reservation.hiker_id,
        });
        if (hiker.role === UserRole.HIKER) {
          await sendReservationUpdate(hiker.email, {
            hikerName: hiker.name,
            hikerSurname: hiker.surname,
            reservationId: result.reservation.id,
            date: new Date(result.reservation.starts_at)
              .toISOString()
              .slice(0, 10),
            startsAt: new Date(result.reservation.starts_at).toLocaleTimeString(
              "it-IT",
              { hour: "2-digit", minute: "2-digit", timeZone: "UTC" },
            ),
            endsAt: new Date(result.reservation.ends_at).toLocaleTimeString(
              "it-IT",
              { hour: "2-digit", minute: "2-digit", timeZone: "UTC" },
            ),
            partySize: result.reservation.party_size,
            tables: result.tables.map((t) => ({
              tableNumber: t.table_number,
              seatsAssigned: t.seats_assigned,
            })),
          });
        }
      } catch (emailError) {
        console.error(
          "Reservation updated, but failed to send email:",
          emailError,
        );
      }

      res.status(200).json(result);
    } catch (error) {
      // Preserve typed errors for the shared HTTP error handler.
      next(error);
    }
  }

  /** Validate the HTTP request and delegate to the repository. */
  async deleteReservation(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const id = requiredString(req.params.id, "id");
      const user = await this.userRepository.getUserByFirebaseUid({
        firebase_uid: res.locals.user.uid,
      });
      const reservation =
        await this.reservationRepository.getReservationById(id);
      assertCanAccessReservation(reservation.hiker_id, user.id, user.role);
      const result = await this.reservationRepository.deleteReservation(id);
      res.status(200).json(result);
    } catch (error) {
      // Preserve typed errors for the shared HTTP error handler.
      next(error);
    }
  }
}
