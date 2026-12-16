import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import { adminAuth } from "../config/firebaseAdmin";
import {
  AppError,
  InternalServerError,
  InvalidRequestError,
  NotFoundError,
  PasswordResetRequiredError,
  TokenMissingOrInvalidError,
} from "../errors/AppError";
import { UserRepository } from "../repository/UserRepository";
import { sendPasswordResetEmail } from "../services/emailService";
import { createHikerDTO, UserDTO } from "../types/UserDTOType";
import { UserRole } from "../types/UserRole";
import { requestObject, requiredString } from "../utils/requestValidation";

interface PasswordResetTokenPayload extends jwt.JwtPayload {
  uid?: unknown;
  email?: unknown;
  purpose?: unknown;
}

const GENERIC_FORGOT_PASSWORD_MESSAGE =
  "If an account with that email exists, a password reset link has been sent.";

export class AuthController {
  private readonly userRepository: UserRepository;

  constructor() {
    this.userRepository = new UserRepository();
  }

  async loginUser(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      // Authentication is performed once by authenticateToken before this handler.
      const { firebaseUid, token } = this.getAuthenticationContext(req, res);
      if (res.locals.user?.requirePasswordReset === true) {
        throw new PasswordResetRequiredError();
      }
      const user = await this.userRepository.getUserByFirebaseUid({
        firebase_uid: firebaseUid,
      });

      // Updating custom claims does not return or refresh an ID token.
      // The client must call getIdToken(true) to receive the updated role claim.
      await adminAuth.setCustomUserClaims(firebaseUid, { role: user.role });

      res.status(200).json({
        message: "Login successful",
        token,
        user: this.toAuthUserResponse(user),
      });
    } catch (error) {
      if (error instanceof NotFoundError) {
        next(
          new NotFoundError(
            "No registered user was found for this Firebase account.",
          ),
        );
        return;
      }

      if (error instanceof AppError) {
        next(error);
        return;
      }

      console.error("Login failed:", error);
      next(
        new InternalServerError("Unable to log in. Please try again later."),
      );
    }
  }

  async registerUser(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const { firebaseUid, token } = this.getAuthenticationContext(req, res);
      const body: unknown = req.body;

      if (body === null || typeof body !== "object" || Array.isArray(body)) {
        throw new InvalidRequestError(
          "The request body must be a JSON object.",
        );
      }

      const data = body as Record<string, unknown>;

      // Identity and role are determined by the server, never by request fields.
      const newUser: createHikerDTO = {
        firebase_uid: firebaseUid,
        name: this.requiredString(data, "name"),
        surname: this.requiredString(data, "surname"),
        email: this.requiredString(data, "email"),
        mobile_number: this.requiredString(data, "mobile_number"),
        notes: this.optionalString(data, "notes"),
        emergency_contact: this.optionalString(data, "emergency_contact"),
        role: UserRole.HIKER,
      };

      const user = await this.userRepository.createHiker({ user: newUser });
      await adminAuth.setCustomUserClaims(firebaseUid, { role: user.role });

      // Keep the existing response status and field names used by the frontend.
      res.status(200).json({
        message: "Registration successful",
        token,
        user: this.toAuthUserResponse(user),
      });
    } catch (error) {
      // Preserve repository errors, including conflicts, for the shared handler.
      if (error instanceof AppError) {
        next(error);
        return;
      }

      console.error("Registration failed:", error);
      next(
        new InternalServerError(
          "Unable to register the hiker. Please try again later.",
        ),
      );
    }
  }

  async forgotPassword(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const body = requestObject(req.body);
      const email = requiredString(body.email, "email").toLowerCase();
      if (!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email)) {
        throw new InvalidRequestError("Please provide a valid email address.");
      }

      try {
        const jwtSecret = this.getJwtSecret();
        const userRecord = await adminAuth.getUserByEmail(email);

        const jti = crypto.randomUUID();
        const existingClaims = userRecord.customClaims ?? {};
        await adminAuth.setCustomUserClaims(userRecord.uid, {
          ...existingClaims,
          resetTokenJti: jti,
        });

        const resetToken = jwt.sign(
          {
            uid: userRecord.uid,
            email: userRecord.email ?? email,
            purpose: "password_reset",
            jti,
          },
          jwtSecret,
          { expiresIn: "24h" },
        );

        const frontendBaseUrl = this.resolveFrontendBaseUrl(req);
        const resetUrl = `${frontendBaseUrl}/reset-password?token=${encodeURIComponent(resetToken)}`;

        await sendPasswordResetEmail(userRecord.email ?? email, {
          name: userRecord.displayName || undefined,
          resetUrl,
        });
      } catch (error) {
        if (this.isFirebaseUserNotFound(error)) {
          res.status(200).json({ message: GENERIC_FORGOT_PASSWORD_MESSAGE });
          return;
        }
        throw error;
      }

      res.status(200).json({ message: GENERIC_FORGOT_PASSWORD_MESSAGE });
    } catch (error) {
      if (error instanceof AppError) {
        next(error);
        return;
      }

      console.error("Forgot password failed:", error);
      next(
        new InternalServerError(
          "Unable to process password reset request. Please try again later.",
        ),
      );
    }
  }

  async resetPassword(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const body = requestObject(req.body);
      const token = requiredString(body.token, "token");
      if (typeof body.newPassword !== "string" || body.newPassword.length < 6) {
        throw new InvalidRequestError(
          "newPassword must be a string with at least 6 characters.",
        );
      }
      const newPassword = body.newPassword;

      const jwtSecret = this.getJwtSecret();
      const payload = this.verifyPasswordResetToken(token, jwtSecret);

      try {
        const userRecord = await adminAuth.getUser(payload.uid);

        if (userRecord.customClaims?.resetTokenJti !== payload.jti) {
          throw new InvalidRequestError(
            "The password reset link is invalid or has already been used.",
          );
        }

        await adminAuth.updateUser(userRecord.uid, { password: newPassword });

        const {
          resetTokenJti: _removedJti,
          requirePasswordReset: _removedReset,
          ...remainingClaims
        } = userRecord.customClaims ?? {};

        await adminAuth.setCustomUserClaims(userRecord.uid, {
          ...remainingClaims,
          requirePasswordReset: false,
        });
        await adminAuth.revokeRefreshTokens(userRecord.uid);
      } catch (error) {
        if (this.isFirebaseUserNotFound(error)) {
          throw new InvalidRequestError(
            "The password reset link is invalid or has expired.",
          );
        }
        throw error;
      }

      res.status(200).json({ message: "Password updated successfully." });
    } catch (error) {
      if (error instanceof AppError) {
        next(error);
        return;
      }

      console.error("Reset password failed:", error);
      next(
        new InternalServerError(
          "Unable to reset password. Please try again later.",
        ),
      );
    }
  }

  private getJwtSecret(): string {
    const secret = process.env.JWT_SECRET?.trim();
    if (!secret) {
      throw new InternalServerError("JWT_SECRET is not configured.");
    }
    return secret;
  }

  private verifyPasswordResetToken(
    token: string,
    jwtSecret: string,
  ): { uid: string; jti: string } {
    try {
      const decoded = jwt.verify(token, jwtSecret);
      if (
        typeof decoded !== "object" ||
        decoded === null ||
        (decoded as PasswordResetTokenPayload).purpose !== "password_reset" ||
        typeof (decoded as PasswordResetTokenPayload).uid !== "string" ||
        typeof (decoded as PasswordResetTokenPayload).jti !== "string"
      ) {
        throw new InvalidRequestError(
          "The password reset link is invalid or has expired.",
        );
      }
      const payload = decoded as PasswordResetTokenPayload;
      return { uid: payload.uid as string, jti: payload.jti as string };
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      throw new InvalidRequestError(
        "The password reset link is invalid or has expired.",
      );
    }
  }

  private isFirebaseUserNotFound(error: unknown): boolean {
    if (typeof error !== "object" || error === null || !("code" in error)) {
      return false;
    }
    return (
      error.code === "auth/user-not-found" ||
      error.code === "auth/invalid-email"
    );
  }

  private normalizeOrigin(value: string): string {
    const trimmed = value.trim();
    let end = trimmed.length;
    while (end > 0 && trimmed[end - 1] === "/") {
      end -= 1;
    }
    return end === trimmed.length ? trimmed : trimmed.slice(0, end);
  }

  private resolveFrontendBaseUrl(req: Request): string {
    const configured = process.env.FRONTEND_URL
      ? this.normalizeOrigin(process.env.FRONTEND_URL)
      : "";
    if (configured) {
      return configured;
    }
    const allowedOrigins = process.env.CORS_ORIGIN
      ? process.env.CORS_ORIGIN.split(",").map((o) => this.normalizeOrigin(o))
      : ["http://localhost:5173", "http://localhost:3000"];
    const rawOrigin = req.get("origin");
    const origin = rawOrigin ? this.normalizeOrigin(rawOrigin) : undefined;
    if (origin && allowedOrigins.includes(origin)) {
      return origin;
    }
    return allowedOrigins[0] ?? "http://localhost:5173";
  }

  private getAuthenticationContext(
    req: Request,
    res: Response,
  ): { firebaseUid: string; token: string } {
    const match = req.headers.authorization?.match(/^Bearer[ \t]+(\S+)$/i);
    const firebaseUid: unknown = res.locals.user?.uid;

    // Only use the UID saved by the token verification middleware.
    if (
      !match ||
      typeof firebaseUid !== "string" ||
      firebaseUid.trim().length === 0
    ) {
      throw new TokenMissingOrInvalidError();
    }

    return { firebaseUid, token: match[1] };
  }

  private requiredString(data: Record<string, unknown>, field: string): string {
    const value = data[field];

    if (typeof value !== "string" || value.trim().length === 0) {
      throw new InvalidRequestError(`"${field}" must be a non-empty string.`);
    }

    return value.trim();
  }

  private optionalString(
    data: Record<string, unknown>,
    field: string,
  ): string | undefined {
    const value = data[field];

    // Optional database fields may be omitted or explicitly sent as null.
    if (value === undefined || value === null) {
      return undefined;
    }

    if (typeof value !== "string") {
      throw new InvalidRequestError(
        `"${field}" must be a string when provided.`,
      );
    }

    return value.trim();
  }

  private toAuthUserResponse(user: UserDTO) {
    const hiker = user.role === UserRole.HIKER ? user : undefined;

    // Preserve the authentication API's camelCase fields for all three roles.
    return {
      id: user.id,
      name: user.name,
      surname: hiker?.surname ?? null,
      email: user.email,
      mobileNumber: hiker?.mobile_number ?? null,
      notes: hiker?.notes ?? null,
      emergencyContact: hiker?.emergency_contact ?? null,
      role: user.role,
    };
  }
}
