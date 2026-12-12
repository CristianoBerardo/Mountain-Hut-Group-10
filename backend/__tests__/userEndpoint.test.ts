import request from "supertest";
import { adminAuth } from "../config/firebaseAdmin";
import app from "../app";
import { pool } from "../connections/PostgreSQL/database";
import { UserRepository } from "../repository/UserRepository";
import { UserRole } from "../types/UserRole";
import { InternalServerError } from "../errors/AppError";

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
    createUser: jest.fn(),
    deleteUser: jest.fn(),
  },
}));

jest.mock("../middleware/authenticateToken", () => ({
  authenticateToken: (_req: any, res: any, next: any) => {
    res.locals.user = { uid: "test-uid", role: "EMPLOYEE" };
    next();
  },
}));

jest.mock("../middleware/authorizeRole", () => ({
  authorizeRole: () => (_req: any, _res: any, next: any) => next(),
}));

const poolQuery = jest.spyOn(pool, "query");

const sampleUser = {
  id: "user-1",
  firebase_uid: "fb-1",
  name: "Mario",
  surname: "Rossi",
  email: "mario@example.com",
  mobile_number: "+39111",
  notes: null,
  emergency_contact: null,
  role: UserRole.HIKER,
};

const sampleWarden = {
  id: "warden-1",
  firebase_uid: "fb-warden",
  name: "Giuseppe",
  surname: null,
  email: "giuseppe@hut.com",
  mobile_number: null,
  notes: null,
  emergency_contact: null,
  role: UserRole.WARDEN,
};

describe("User Endpoints (/api/v1/users)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("GET /api/v1/users", () => {
    it("returns list of users", async () => {
      poolQuery.mockResolvedValueOnce({
        rows: [sampleUser, sampleWarden],
      } as never);

      const res = await request(app).get("/api/v1/users");
      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(2);
      expect(res.body[0].role).toBe(UserRole.HIKER);
      expect(res.body[1].role).toBe(UserRole.WARDEN);
    });

    it("returns 404 when no users found", async () => {
      poolQuery.mockResolvedValueOnce({ rows: [] } as never);

      const res = await request(app).get("/api/v1/users");
      expect(res.status).toBe(404);
      expect(res.body.code).toBe("NOT_FOUND");
    });

    it("returns 500 when database query fails", async () => {
      const consoleSpy = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});
      try {
        poolQuery.mockRejectedValueOnce(new Error("DB error") as never);

        const res = await request(app).get("/api/v1/users");
        expect(res.status).toBe(500);
        expect(consoleSpy).toHaveBeenCalled();
      } finally {
        consoleSpy.mockRestore();
      }
    });
  });

  describe("GET /api/v1/users/:firebase_uid", () => {
    it("returns user by firebase_uid", async () => {
      poolQuery.mockResolvedValueOnce({ rows: [sampleUser] } as never);

      const res = await request(app).get("/api/v1/users/fb-1");
      expect(res.status).toBe(200);
      expect(res.body.firebase_uid).toBe("fb-1");
    });

    it("returns 404 when user by firebase_uid is not found", async () => {
      poolQuery.mockResolvedValueOnce({ rows: [] } as never);

      const res = await request(app).get("/api/v1/users/non-existent");
      expect(res.status).toBe(404);
    });

    it("returns 500 when multiple users share same UID", async () => {
      const consoleSpy = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});
      try {
        poolQuery.mockResolvedValueOnce({
          rows: [sampleUser, sampleUser],
        } as never);

        const res = await request(app).get("/api/v1/users/duplicate-uid");
        expect(res.status).toBe(500);
        expect(consoleSpy).toHaveBeenCalled();
      } finally {
        consoleSpy.mockRestore();
      }
    });

    it("handles whitespace or blank firebase_uid", async () => {
      const consoleSpy = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});
      try {
        const res = await request(app).get("/api/v1/users/%20");
        expect(res.status).toBe(500);
        expect(consoleSpy).toHaveBeenCalled();
      } finally {
        consoleSpy.mockRestore();
      }
    });
  });

  describe("GET /api/v1/users/search", () => {
    it("returns matching hikers", async () => {
      poolQuery.mockResolvedValueOnce({ rows: [sampleUser] } as never);

      const res = await request(app).get("/api/v1/users/search?q=Mario");
      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0].name).toBe(sampleUser.name);
    });

    it("returns 400 when query parameter q is missing", async () => {
      const res = await request(app).get("/api/v1/users/search");
      expect(res.status).toBe(400);
      expect(res.body.code).toBe("INVALID_REQUEST");
    });
  });

  describe("POST /api/v1/users/hiker", () => {
    it("creates a temporary hiker with name and optional phone", async () => {
      poolQuery.mockResolvedValueOnce({
        rows: [
          {
            id: "temp-uuid-1",
            firebase_uid: "temp-123",
            name: "Luca",
            surname: "",
            email: "temp-123@temporary.local",
            mobile_number: "+39111222",
            notes: null,
            emergency_contact: null,
            role: UserRole.HIKER,
          },
        ],
      } as never);

      const res = await request(app)
        .post("/api/v1/users/hiker")
        .send({ mode: "temporary", name: "Luca", mobile_number: "+39111222" });

      expect(res.status).toBe(201);
      expect(res.body.hiker.name).toBe("Luca");
      expect(res.body.generatedPassword).toBeUndefined();
      expect(adminAuth.createUser).not.toHaveBeenCalled();
    });

    it("creates a full hiker account in Firebase and PostgreSQL with generated password", async () => {
      (adminAuth.createUser as jest.Mock).mockResolvedValueOnce({
        uid: "fb-new-hiker",
      });
      (adminAuth.setCustomUserClaims as jest.Mock).mockResolvedValueOnce(
        undefined,
      );
      poolQuery.mockResolvedValueOnce({
        rows: [
          {
            id: "full-uuid-1",
            firebase_uid: "fb-new-hiker",
            name: "Anna",
            surname: "Verdi",
            email: "anna@example.com",
            mobile_number: "+39333444",
            notes: null,
            emergency_contact: null,
            role: UserRole.HIKER,
          },
        ],
      } as never);

      const res = await request(app).post("/api/v1/users/hiker").send({
        mode: "full",
        name: "Anna",
        surname: "Verdi",
        email: "anna@example.com",
        mobile_number: "+39333444",
      });

      expect(res.status).toBe(201);
      expect(res.body.hiker.email).toBe("anna@example.com");
      expect(typeof res.body.generatedPassword).toBe("string");
      expect(res.body.generatedPassword.length).toBeGreaterThanOrEqual(8);
      expect(adminAuth.setCustomUserClaims).toHaveBeenCalledWith(
        "fb-new-hiker",
        { role: UserRole.HIKER, requirePasswordReset: true },
      );
    });

    it("returns 400 for invalid mode", async () => {
      const res = await request(app)
        .post("/api/v1/users/hiker")
        .send({ mode: "unknown", name: "Luca" });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe("INVALID_REQUEST");
    });
  });

  describe("UserRepository Unit Tests", () => {
    const userRepo = new UserRepository();

    it("getUserById returns user when found", async () => {
      poolQuery.mockResolvedValueOnce({ rows: [sampleUser] } as never);

      const user = await userRepo.getUserById({ id: sampleUser.id });
      expect(user.id).toBe(sampleUser.id);
    });

    it("getUserById throws NotFoundError when not found", async () => {
      poolQuery.mockResolvedValueOnce({ rows: [] } as never);

      await expect(userRepo.getUserById({ id: "missing" })).rejects.toThrow(
        "User not found",
      );
    });

    it("throws InternalServerError when stored hiker has missing surname", async () => {
      poolQuery.mockResolvedValueOnce({
        rows: [{ ...sampleUser, surname: null }],
      } as never);

      await expect(userRepo.getUserById({ id: "hiker-bad" })).rejects.toThrow(
        InternalServerError,
      );
    });

    it("throws InternalServerError when stored user has unsupported role", async () => {
      poolQuery.mockResolvedValueOnce({
        rows: [{ ...sampleUser, role: "ALIEN" }],
      } as never);

      await expect(userRepo.getUserById({ id: "alien" })).rejects.toThrow(
        "The stored user has an unsupported role.",
      );
    });

    it("createHiker throws when database returns empty row", async () => {
      poolQuery.mockResolvedValueOnce({ rows: [] } as never);

      await expect(
        userRepo.createHiker({
          user: {
            firebase_uid: "uid",
            name: "Test",
            surname: "Hiker",
            email: "test@hiker.com",
            mobile_number: "+123",
            role: UserRole.HIKER,
          },
        }),
      ).rejects.toThrow(InternalServerError);
    });

    it("createHiker throws when returned user does not have HIKER role", async () => {
      poolQuery.mockResolvedValueOnce({
        rows: [{ ...sampleUser, role: UserRole.EMPLOYEE }],
      } as never);

      await expect(
        userRepo.createHiker({
          user: {
            firebase_uid: "uid",
            name: "Test",
            surname: "Hiker",
            email: "test@hiker.com",
            mobile_number: "+123",
            role: UserRole.HIKER,
          },
        }),
      ).rejects.toThrow("The created user does not have the HIKER role.");
    });
  });
});
