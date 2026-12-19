import jwt from "jsonwebtoken";
import request from "supertest";
import app from "../app";
import { pool } from "../connections/PostgreSQL/database";
import { adminAuth } from "../config/firebaseAdmin";
import { sendPasswordResetEmail } from "../services/emailService";
import { UserRole } from "../types/UserRole";

jest.mock("../connections/PostgreSQL/database", () => ({
  pool: {
    connect: jest.fn(),
    query: jest.fn(),
  },
}));

jest.mock("../config/firebaseAdmin", () => ({
  adminAuth: {
    verifyIdToken: jest.fn(),
    setCustomUserClaims: jest.fn(),
    getUserByEmail: jest.fn(),
    getUser: jest.fn(),
    updateUser: jest.fn(),
    revokeRefreshTokens: jest.fn(),
  },
}));

jest.mock("../services/emailService", () => ({
  sendPasswordResetEmail: jest.fn(),
}));

let mockUser: any = { uid: "firebase-uid-123", role: UserRole.HIKER };

jest.mock("../middleware/authenticateToken", () => ({
  authenticateToken: (req: any, res: any, next: any) => {
    if (!req.headers.authorization?.startsWith("Bearer ")) {
      return res.status(401).json({
        code: "TOKEN_MISSING_INVALID",
        error: "Authorization header is missing or invalid",
      });
    }
    res.locals.user = mockUser;
    next();
  },
}));

const poolQuery = jest.spyOn(pool, "query");

const sampleHikerRow = {
  id: "user-uuid-1",
  firebase_uid: "firebase-uid-123",
  name: "John",
  surname: "Doe",
  email: "john.doe@example.com",
  mobile_number: "+391234567890",
  notes: "Vegetarian",
  emergency_contact: "+390987654321",
  role: UserRole.HIKER,
};

const sampleEmployeeRow = {
  id: "user-uuid-2",
  firebase_uid: "firebase-uid-456",
  name: "Mario",
  surname: null,
  email: "mario@hut.com",
  mobile_number: null,
  notes: null,
  emergency_contact: null,
  role: UserRole.EMPLOYEE,
};

describe("Auth Endpoints (/api/v1/auth)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUser = { uid: "firebase-uid-123", role: UserRole.HIKER };
  });

  describe("POST /api/v1/auth/login", () => {
    it("logs in successfully as hiker and updates custom claims", async () => {
      poolQuery.mockResolvedValueOnce({ rows: [sampleHikerRow] } as never);
      (adminAuth.setCustomUserClaims as jest.Mock).mockResolvedValueOnce(
        undefined,
      );

      const res = await request(app)
        .post("/api/v1/auth/login")
        .set("Authorization", "Bearer valid-firebase-token");

      expect(res.status).toBe(200);
      expect(res.body.message).toBe("Login successful");
      expect(res.body.token).toBe("valid-firebase-token");
      expect(res.body.user).toEqual({
        id: sampleHikerRow.id,
        name: sampleHikerRow.name,
        surname: sampleHikerRow.surname,
        email: sampleHikerRow.email,
        mobileNumber: sampleHikerRow.mobile_number,
        notes: sampleHikerRow.notes,
        emergencyContact: sampleHikerRow.emergency_contact,
        role: UserRole.HIKER,
      });
      expect(adminAuth.setCustomUserClaims).toHaveBeenCalledWith(
        "firebase-uid-123",
        { role: UserRole.HIKER },
      );
    });

    it("logs in successfully as employee", async () => {
      mockUser = { uid: "firebase-uid-456", role: UserRole.EMPLOYEE };
      poolQuery.mockResolvedValueOnce({ rows: [sampleEmployeeRow] } as never);

      const res = await request(app)
        .post("/api/v1/auth/login")
        .set("Authorization", "Bearer valid-token");

      expect(res.status).toBe(200);
      expect(res.body.user.role).toBe(UserRole.EMPLOYEE);
      expect(res.body.user.surname).toBeNull();
    });

    it("returns 404 when user is not found in database", async () => {
      poolQuery.mockResolvedValueOnce({ rows: [] } as never);

      const res = await request(app)
        .post("/api/v1/auth/login")
        .set("Authorization", "Bearer valid-token");

      expect(res.status).toBe(404);
      expect(res.body.code).toBe("NOT_FOUND");
    });

    it("returns 403 PASSWORD_RESET_REQUIRED when requirePasswordReset claim is true", async () => {
      mockUser = {
        uid: "firebase-uid-123",
        role: UserRole.HIKER,
        requirePasswordReset: true,
      };

      const res = await request(app)
        .post("/api/v1/auth/login")
        .set("Authorization", "Bearer valid-token");

      expect(res.status).toBe(403);
      expect(res.body.code).toBe("PASSWORD_RESET_REQUIRED");
      expect(adminAuth.setCustomUserClaims).not.toHaveBeenCalled();
    });

    it("returns 401 when token is missing", async () => {
      const res = await request(app).post("/api/v1/auth/login");
      expect(res.status).toBe(401);
    });

    it("returns 500 when database error occurs", async () => {
      const consoleSpy = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});
      try {
        poolQuery.mockRejectedValueOnce(
          new Error("Unexpected DB failure") as never,
        );

        const res = await request(app)
          .post("/api/v1/auth/login")
          .set("Authorization", "Bearer valid-token");

        expect(res.status).toBe(500);
        expect(res.body.code).toBe("INTERNAL_SERVER_ERROR");
        expect(consoleSpy).toHaveBeenCalled();
      } finally {
        consoleSpy.mockRestore();
      }
    });
  });

  describe("POST /api/v1/auth/register", () => {
    const validRegisterBody = {
      name: "John",
      surname: "Doe",
      email: "john.doe@example.com",
      mobile_number: "+391234567890",
      notes: "Vegetarian",
      emergency_contact: "+390987654321",
    };

    it("registers hiker successfully", async () => {
      poolQuery.mockResolvedValueOnce({ rows: [sampleHikerRow] } as never);

      const res = await request(app)
        .post("/api/v1/auth/register")
        .set("Authorization", "Bearer token-123")
        .send(validRegisterBody);

      expect(res.status).toBe(200);
      expect(res.body.message).toBe("Registration successful");
      expect(res.body.user.name).toBe("John");
    });

    it("rejects non-object body", async () => {
      const res = await request(app)
        .post("/api/v1/auth/register")
        .set("Authorization", "Bearer token-123")
        .send("invalid string body");

      expect(res.status).toBe(400);
      expect(res.body.code).toBe("INVALID_REQUEST");
    });

    it("rejects missing required string fields", async () => {
      const res = await request(app)
        .post("/api/v1/auth/register")
        .set("Authorization", "Bearer token-123")
        .send({
          ...validRegisterBody,
          name: "",
        });

      expect(res.status).toBe(400);
    });

    it("rejects invalid optional string types", async () => {
      const res = await request(app)
        .post("/api/v1/auth/register")
        .set("Authorization", "Bearer token-123")
        .send({
          ...validRegisterBody,
          notes: 12345, // invalid type
        });

      expect(res.status).toBe(400);
    });

    it("handles conflict error when user already exists (409)", async () => {
      poolQuery.mockRejectedValueOnce({
        code: "23505", // Postgres unique_violation
        message: "duplicate key value",
      } as never);

      const res = await request(app)
        .post("/api/v1/auth/register")
        .set("Authorization", "Bearer token-123")
        .send(validRegisterBody);

      expect(res.status).toBe(409);
      expect(res.body.code).toBe("CONFLICT");
    });
  });

  describe("POST /api/v1/auth/forgot-password", () => {
    const originalJwtSecret = process.env.JWT_SECRET;

    beforeEach(() => {
      process.env.JWT_SECRET = "test-jwt-secret";
    });

    afterEach(() => {
      process.env.JWT_SECRET = originalJwtSecret;
    });

    it("generates a 24h reset token, saves resetTokenJti claim, and sends custom email", async () => {
      (adminAuth.getUserByEmail as jest.Mock).mockResolvedValueOnce({
        uid: "fb-hiker-1",
        email: "john.doe@example.com",
        displayName: "John Doe",
        customClaims: { role: UserRole.HIKER, requirePasswordReset: true },
      });
      (adminAuth.setCustomUserClaims as jest.Mock).mockResolvedValueOnce(
        undefined,
      );
      (sendPasswordResetEmail as jest.Mock).mockResolvedValueOnce(undefined);

      const res = await request(app)
        .post("/api/v1/auth/forgot-password")
        .set("Origin", "http://localhost:5173")
        .send({ email: "John.Doe@example.com" });

      expect(res.status).toBe(200);
      expect(adminAuth.setCustomUserClaims).toHaveBeenCalledWith(
        "fb-hiker-1",
        expect.objectContaining({
          role: UserRole.HIKER,
          requirePasswordReset: true,
          resetTokenJti: expect.any(String),
        }),
      );
      expect(sendPasswordResetEmail).toHaveBeenCalledTimes(1);
      const [sentTo, details] = (sendPasswordResetEmail as jest.Mock).mock
        .calls[0];
      expect(sentTo).toBe("john.doe@example.com");
      expect(details.name).toBe("John Doe");
      expect(details.resetUrl).toContain(
        "http://localhost:5173/reset-password?token=",
      );
    });

    it("returns 200 without sending email when Firebase user does not exist", async () => {
      (adminAuth.getUserByEmail as jest.Mock).mockRejectedValueOnce({
        code: "auth/user-not-found",
      });

      const res = await request(app)
        .post("/api/v1/auth/forgot-password")
        .send({ email: "missing@example.com" });

      expect(res.status).toBe(200);
      expect(sendPasswordResetEmail).not.toHaveBeenCalled();
    });

    it("returns 400 when email is missing or invalid", async () => {
      const res = await request(app)
        .post("/api/v1/auth/forgot-password")
        .send({ email: "not-an-email" });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe("INVALID_REQUEST");
    });
  });

  describe("POST /api/v1/auth/reset-password", () => {
    const originalJwtSecret = process.env.JWT_SECRET;

    beforeEach(() => {
      process.env.JWT_SECRET = "test-jwt-secret";
    });

    afterEach(() => {
      process.env.JWT_SECRET = originalJwtSecret;
    });

    it("resets password, clears requirePasswordReset and resetTokenJti, and revokes tokens", async () => {
      const token = jwt.sign(
        {
          uid: "fb-hiker-1",
          email: "john@example.com",
          purpose: "password_reset",
          jti: "jti-123",
        },
        "test-jwt-secret",
        { expiresIn: "24h" },
      );

      (adminAuth.getUser as jest.Mock).mockResolvedValueOnce({
        uid: "fb-hiker-1",
        customClaims: {
          role: UserRole.HIKER,
          requirePasswordReset: true,
          resetTokenJti: "jti-123",
        },
      });
      (adminAuth.updateUser as jest.Mock).mockResolvedValueOnce({});
      (adminAuth.setCustomUserClaims as jest.Mock).mockResolvedValueOnce(
        undefined,
      );
      (adminAuth.revokeRefreshTokens as jest.Mock).mockResolvedValueOnce(
        undefined,
      );

      const res = await request(app)
        .post("/api/v1/auth/reset-password")
        .send({ token, newPassword: "NewSecurePassword123" });

      expect(res.status).toBe(200);
      expect(adminAuth.updateUser).toHaveBeenCalledWith("fb-hiker-1", {
        password: "NewSecurePassword123",
      });
      expect(adminAuth.setCustomUserClaims).toHaveBeenCalledWith("fb-hiker-1", {
        role: UserRole.HIKER,
        requirePasswordReset: false,
      });
      expect(adminAuth.revokeRefreshTokens).toHaveBeenCalledWith("fb-hiker-1");
    });

    it("rejects already-used reset token (single-use check)", async () => {
      const token = jwt.sign(
        {
          uid: "fb-hiker-1",
          email: "john@example.com",
          purpose: "password_reset",
          jti: "jti-old",
        },
        "test-jwt-secret",
        { expiresIn: "24h" },
      );

      (adminAuth.getUser as jest.Mock).mockResolvedValueOnce({
        uid: "fb-hiker-1",
        customClaims: {
          role: UserRole.HIKER,
          requirePasswordReset: false,
        },
      });

      const res = await request(app)
        .post("/api/v1/auth/reset-password")
        .send({ token, newPassword: "NewSecurePassword123" });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe("INVALID_REQUEST");
      expect(adminAuth.updateUser).not.toHaveBeenCalled();
    });

    it("rejects expired or tampered reset tokens", async () => {
      const expiredToken = jwt.sign(
        {
          uid: "fb-hiker-1",
          purpose: "password_reset",
          jti: "jti-exp",
        },
        "test-jwt-secret",
        { expiresIn: -10 },
      );

      const res = await request(app)
        .post("/api/v1/auth/reset-password")
        .send({ token: expiredToken, newPassword: "NewSecurePassword123" });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe("INVALID_REQUEST");
    });

    it("rejects passwords shorter than 6 characters", async () => {
      const res = await request(app)
        .post("/api/v1/auth/reset-password")
        .send({ token: "some-token", newPassword: "123" });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe("INVALID_REQUEST");
    });
  });
});
