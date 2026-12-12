import crypto from "crypto";
import { NextFunction, Request, Response } from "express";
import { adminAuth } from "../config/firebaseAdmin";
import { InvalidRequestError } from "../errors/AppError";
import { UserRepository } from "../repository/UserRepository";
import { UserDTO } from "../types/UserDTOType";
import { UserRole } from "../types/UserRole";
import {
  optionalString,
  requestObject,
  requiredString,
} from "../utils/requestValidation";

export class UserController {
  private userRespository: UserRepository;

  constructor() {
    this.userRespository = new UserRepository();
  }

  async getUsers(req: Request, res: Response, next: Function): Promise<void> {
    try {
      const result: UserDTO[] = await this.userRespository.getUsers();

      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async getUserByFirebaseUid(
    req: Request,
    res: Response,
    next: Function,
  ): Promise<void> {
    try {
      const { firebase_uid } = req.params;

      const firebaseUidTrimmed = firebase_uid.trim();

      if (firebaseUidTrimmed.length === 0) {
        throw new Error("Firebase_uid is required");
      }

      const user = await this.userRespository.getUserByFirebaseUid({
        firebase_uid: firebaseUidTrimmed,
      });

      res.status(200).json(user);
    } catch (error) {
      next(error);
    }
  }

  async searchHikers(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const query = requiredString(req.query.q, "q");
      const hikers = await this.userRespository.searchHikers(query);
      res.status(200).json(hikers);
    } catch (error) {
      next(error);
    }
  }

  async createHikerByEmployee(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    let createdFirebaseUid: string | null = null;
    try {
      const body = requestObject(req.body);
      const mode = requiredString(body.mode, "mode");

      if (mode === "temporary") {
        const name = requiredString(body.name, "name");
        const mobileNumber = optionalString(
          body.mobile_number,
          "mobile_number",
        );
        const hiker = await this.userRespository.createTemporaryHiker({
          name,
          mobile_number: mobileNumber,
        });
        res.status(201).json({ hiker });
        return;
      }

      if (mode === "full") {
        const name = requiredString(body.name, "name");
        const surname = requiredString(body.surname, "surname");
        const email = requiredString(body.email, "email");
        const mobileNumber = requiredString(
          body.mobile_number,
          "mobile_number",
        );
        const notes = optionalString(body.notes, "notes");
        const emergencyContact = optionalString(
          body.emergency_contact,
          "emergency_contact",
        );

        const generatedPassword = crypto.randomBytes(9).toString("base64url");
        const firebaseUser = await adminAuth.createUser({
          email,
          password: generatedPassword,
          displayName: `${name} ${surname}`,
        });
        createdFirebaseUid = firebaseUser.uid;

        await adminAuth.setCustomUserClaims(firebaseUser.uid, {
          role: UserRole.HIKER,
          requirePasswordReset: true,
        });

        const hiker = await this.userRespository.createHiker({
          user: {
            firebase_uid: firebaseUser.uid,
            name,
            surname,
            email,
            mobile_number: mobileNumber,
            notes,
            emergency_contact: emergencyContact,
            role: UserRole.HIKER,
          },
        });

        res.status(201).json({ hiker, generatedPassword });
        return;
      }

      throw new InvalidRequestError(
        'mode must be either "temporary" or "full"',
      );
    } catch (error) {
      if (createdFirebaseUid) {
        await adminAuth.deleteUser(createdFirebaseUid).catch(() => undefined);
      }
      next(error);
    }
  }
}
