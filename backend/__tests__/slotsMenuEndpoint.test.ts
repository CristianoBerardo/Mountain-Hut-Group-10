import request from "supertest";
import app from "../app";
import { adminAuth } from "../config/firebaseAdmin";
import { pool } from "../connections/PostgreSQL/database";

jest.mock("../connections/PostgreSQL/database", () => ({
  pool: { connect: jest.fn(), query: jest.fn() },
}));

jest.mock("../config/firebaseAdmin", () => ({
  adminAuth: {
    verifyIdToken: jest.fn(),
    setCustomUserClaims: jest.fn(),
  },
}));

const clientQuery = jest.fn();
const release = jest.fn();
const client = { query: clientQuery, release };
const connectMock = pool.connect as unknown as jest.Mock;
const tokenMock = adminAuth.verifyIdToken as jest.Mock;
const slotId = "aaaaaaaa-0001-0001-0001-000000000001";
const menuId = "bbbbbbbb-0001-0001-0001-000000000001";
const endpoint = `/api/v1/slots/${slotId}/menu`;
const now = Date.parse("2030-01-15T12:00:00.000Z");
const slot = { id: slotId, date: "2030-01-16", starts_at: "12:00:00" };
const menu = {
  id: menuId,
  content: "<p><strong>Menu</strong></p><ul><li><p>Soup</p></li></ul>",
  created_at: "2030-01-14T12:00:00.000Z",
};
const assignment = {
  id: "cccccccc-0001-0001-0001-000000000001",
  meal_slot_id: slotId,
  assigned_at: "2030-01-15T12:00:00.000Z",
};

function assignMenu() {
  return request(app)
    .post(endpoint)
    .set("Authorization", "Bearer employee-token")
    .send({ menu_id: menuId });
}

function expectRolledBack() {
  expect(clientQuery).toHaveBeenCalledWith("ROLLBACK");
  expect(clientQuery).not.toHaveBeenCalledWith("COMMIT");
  expect(release).toHaveBeenCalledTimes(1);
}

describe("POST /api/v1/slots/:id/menu", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(Date, "now").mockReturnValue(now);
    jest.spyOn(console, "error").mockImplementation(() => {});
    connectMock.mockResolvedValue(client);
    tokenMock.mockResolvedValue({ uid: "employee-uid", role: "EMPLOYEE" });
    clientQuery.mockImplementation(async (sql: string) => {
      if (sql.includes("FROM meal_slot")) return { rows: [slot] };
      if (sql.includes("FROM menu")) return { rows: [menu] };
      if (sql.includes("INSERT INTO meal_slot_menu")) {
        return { rows: [assignment] };
      }
      return { rows: [] };
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each(["EMPLOYEE", "WARDEN"])(
    "assigns an existing menu as %s and returns the nested menu",
    async (role) => {
      tokenMock.mockResolvedValue({ uid: "staff-uid", role });
      const response = await assignMenu();

      expect(response.status).toBe(201);
      expect(response.body).toEqual({ ...assignment, menu });
      expect(clientQuery.mock.calls[0]).toEqual(["BEGIN"]);
      expect(clientQuery).toHaveBeenCalledWith(
        expect.stringContaining("FOR UPDATE"),
        [slotId],
      );
      expect(clientQuery).toHaveBeenCalledWith(
        expect.stringContaining("FOR KEY SHARE"),
        [menuId],
      );
      expect(clientQuery).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO meal_slot_menu"),
        [slotId, menuId],
      );
      expect(clientQuery).toHaveBeenCalledWith("COMMIT");
      expect(clientQuery).not.toHaveBeenCalledWith("ROLLBACK");
      expect(pool.query).not.toHaveBeenCalled();
      expect(release).toHaveBeenCalledTimes(1);
    },
  );

  it("returns 404 and rolls back when the slot does not exist", async () => {
    clientQuery.mockResolvedValueOnce({ rows: [] });
    clientQuery.mockResolvedValueOnce({ rows: [] });

    const response = await assignMenu();

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      code: "NOT_FOUND",
      error: "Slot not found.",
    });
    expectRolledBack();
  });

  it.each(["11:59:59", "12:00:00"])(
    "rejects a slot starting at %s when it is already noon",
    async (startsAt) => {
      clientQuery.mockResolvedValueOnce({ rows: [] });
      clientQuery.mockResolvedValueOnce({
        rows: [{ ...slot, date: "2030-01-15", starts_at: startsAt }],
      });

      const response = await assignMenu();

      expect(response.status).toBe(409);
      expect(response.body.code).toBe("CONFLICT");
      expect(clientQuery).not.toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO meal_slot_menu"),
        expect.anything(),
      );
      expectRolledBack();
    },
  );

  it("rejects a slot that starts while waiting for the menu lock", async () => {
    clientQuery.mockResolvedValueOnce({ rows: [] });
    clientQuery.mockResolvedValueOnce({
      rows: [{ ...slot, date: "2030-01-15", starts_at: "12:00:01" }],
    });
    clientQuery.mockImplementationOnce(async () => {
      jest.spyOn(Date, "now").mockReturnValue(now + 1000);
      return { rows: [menu] };
    });

    const response = await assignMenu();

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("CONFLICT");
    expect(clientQuery).not.toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO meal_slot_menu"),
      expect.anything(),
    );
    expectRolledBack();
  });

  it("returns 404 and rolls back when the menu does not exist", async () => {
    clientQuery.mockResolvedValueOnce({ rows: [] });
    clientQuery.mockResolvedValueOnce({ rows: [slot] });
    clientQuery.mockResolvedValueOnce({ rows: [] });

    const response = await assignMenu();

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      code: "NOT_FOUND",
      error: "Menu not found.",
    });
    expectRolledBack();
  });

  it("returns 409 without replacing an existing assignment", async () => {
    clientQuery.mockResolvedValueOnce({ rows: [] });
    clientQuery.mockResolvedValueOnce({ rows: [slot] });
    clientQuery.mockResolvedValueOnce({ rows: [menu] });
    clientQuery.mockRejectedValueOnce({ code: "23505" });

    const response = await assignMenu();

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      code: "CONFLICT",
      error: "A menu is already assigned to this slot.",
    });
    expectRolledBack();
  });

  it("returns 500 and rolls back an unexpected database failure", async () => {
    clientQuery.mockResolvedValueOnce({ rows: [] });
    clientQuery.mockRejectedValueOnce(new Error("Database failure"));

    const response = await assignMenu();

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      code: "INTERNAL_SERVER_ERROR",
      error: "Unable to assign the menu to the slot.",
    });
    expectRolledBack();
  });

  it("discards the connection if rollback fails", async () => {
    clientQuery.mockResolvedValueOnce({ rows: [] });
    clientQuery.mockRejectedValueOnce(new Error("Database failure"));
    clientQuery.mockRejectedValueOnce(new Error("Rollback failure"));

    const response = await assignMenu();

    expect(response.status).toBe(500);
    expect(release).toHaveBeenCalledTimes(1);
    expect(release).toHaveBeenCalledWith(true);
  });

  it("handles connection failure without attempting rollback", async () => {
    connectMock.mockRejectedValueOnce(new Error("Connection failure"));

    const response = await assignMenu();

    expect(response.status).toBe(500);
    expect(clientQuery).not.toHaveBeenCalled();
    expect(release).not.toHaveBeenCalled();
  });

  it.each([
    { body: {} },
    { body: { menu_id: "   " } },
    { body: { menu_id: 123 } },
    { body: [] },
  ])(
    "rejects invalid input %j before connecting to the database",
    async ({ body }) => {
      const response = await request(app)
        .post(endpoint)
        .set("Authorization", "Bearer employee-token")
        .send(body);

      expect(response.status).toBe(400);
      expect(response.body.code).toBe("INVALID_REQUEST");
      expect(connectMock).not.toHaveBeenCalled();
    },
  );

  it("rejects unauthenticated requests before accessing the database", async () => {
    const response = await request(app)
      .post(endpoint)
      .send({ menu_id: menuId });

    expect(response.status).toBe(401);
    expect(connectMock).not.toHaveBeenCalled();
  });

  it("rejects hiker requests before accessing the database", async () => {
    tokenMock.mockResolvedValue({ uid: "hiker-uid", role: "HIKER" });

    const response = await assignMenu();

    expect(response.status).toBe(403);
    expect(connectMock).not.toHaveBeenCalled();
  });

  it("allows assignment one millisecond before the slot starts", async () => {
    clientQuery.mockResolvedValueOnce({ rows: [] });
    clientQuery.mockResolvedValueOnce({
      rows: [{ ...slot, date: "2030-01-15", starts_at: "12:00:00.001" }],
    });
    const response = await assignMenu();

    expect(response.status).toBe(201);
    expect(clientQuery).toHaveBeenCalledWith("COMMIT");
  });

  it("maps an invalid menu identifier to 400 and rolls back", async () => {
    clientQuery.mockResolvedValueOnce({ rows: [] });
    clientQuery.mockResolvedValueOnce({ rows: [slot] });
    clientQuery.mockRejectedValueOnce({ code: "22P02" });
    const response = await assignMenu();

    expect(response.status).toBe(400);
    expectRolledBack();
  });
});

// GET remains available for past slots while DELETE protects their assignments
describe("GET /api/v1/slots/:id/menu", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(console, "error").mockImplementation(() => {});
    tokenMock.mockResolvedValue({ uid: "hiker-uid", role: "HIKER" });
    (pool.query as jest.Mock).mockResolvedValue({ rows: [menu] });
  });

  afterEach(() => jest.restoreAllMocks());

  it.each(["HIKER", "EMPLOYEE", "WARDEN"])(
    "returns the assigned menu for %s",
    async (role) => {
      tokenMock.mockResolvedValue({ uid: "user-uid", role });
      const response = await request(app)
        .get(endpoint)
        .set("Authorization", "Bearer user-token");

      expect(response.status).toBe(200);
      expect(response.body).toEqual(menu);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("WHERE msm.meal_slot_id = $1"),
        [slotId],
      );
      expect(connectMock).not.toHaveBeenCalled();
    },
  );

  it("keeps historical menus readable after the slot has started", async () => {
    jest.spyOn(Date, "now").mockReturnValue(Date.parse("2040-01-01T00:00:00Z"));
    const response = await request(app)
      .get(endpoint)
      .set("Authorization", "Bearer hiker-token");

    expect(response.status).toBe(200);
    expect(response.body).toEqual(menu);
  });

  it("returns 404 when no menu is assigned or the slot does not exist", async () => {
    (pool.query as jest.Mock).mockResolvedValueOnce({ rows: [] });
    const response = await request(app)
      .get(endpoint)
      .set("Authorization", "Bearer hiker-token");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      code: "NOT_FOUND",
      error: "No menu assigned to this slot.",
    });
  });

  it("translates an invalid slot identifier to 400", async () => {
    (pool.query as jest.Mock).mockRejectedValueOnce({ code: "22P02" });
    const response = await request(app)
      .get("/api/v1/slots/invalid/menu")
      .set("Authorization", "Bearer hiker-token");

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("INVALID_REQUEST");
  });

  it("returns 500 on a database failure", async () => {
    (pool.query as jest.Mock).mockRejectedValueOnce(new Error("Lookup failed"));
    const response = await request(app)
      .get(endpoint)
      .set("Authorization", "Bearer hiker-token");

    expect(response.status).toBe(500);
    expect(response.body.code).toBe("INTERNAL_SERVER_ERROR");
  });

  it("requires authentication before reading the menu", async () => {
    const response = await request(app).get(endpoint);

    expect(response.status).toBe(401);
    expect(pool.query).not.toHaveBeenCalled();
  });
});

describe("DELETE /api/v1/slots/:id/menu", () => {
  let slotStart: string;
  let missingSlot: boolean;
  let missingAssignment: boolean;
  let failure: "" | "lookup" | "delete" | "commit";
  let rollbackFails: boolean;
  let startsDuringWait: boolean;

  function removeMenu() {
    return request(app)
      .delete(endpoint)
      .set("Authorization", "Bearer staff-token");
  }

  function writes() {
    return clientQuery.mock.calls.filter(([sql]: [string]) =>
      /^(INSERT|UPDATE|DELETE) /.test(sql.trim()),
    );
  }

  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(Date, "now").mockReturnValue(now);
    jest.spyOn(console, "error").mockImplementation(() => {});
    slotStart = "2030-01-16T12:00:00";
    missingSlot = false;
    missingAssignment = false;
    failure = "";
    rollbackFails = false;
    startsDuringWait = false;
    tokenMock.mockResolvedValue({ uid: "staff-uid", role: "EMPLOYEE" });
    connectMock.mockResolvedValue(client);
    clientQuery.mockImplementation(async (sql: string) => {
      const text = sql.trim();
      if (text === "ROLLBACK" && rollbackFails)
        throw new Error("Rollback failed");
      if (text === "COMMIT" && failure === "commit")
        throw new Error("Commit failed");
      if (["BEGIN", "COMMIT", "ROLLBACK"].includes(text)) return { rows: [] };
      if (text.startsWith("DELETE FROM meal_slot_menu")) {
        if (failure === "delete") throw new Error("Delete failed");
        return { rows: [], rowCount: 1 };
      }
      if (text.includes("FROM meal_slot_menu")) {
        if (startsDuringWait)
          jest.spyOn(Date, "now").mockReturnValue(now + 1000);
        return { rows: missingAssignment ? [] : [{ id: assignment.id }] };
      }
      if (text.includes("FROM meal_slot")) {
        if (failure === "lookup") throw new Error("Lookup failed");
        return {
          rows: missingSlot
            ? []
            : [
                {
                  id: slotId,
                  date: slotStart.slice(0, 10),
                  starts_at: slotStart.slice(11),
                },
              ],
        };
      }
      throw new Error("Unexpected query");
    });
  });

  afterEach(() => jest.restoreAllMocks());

  it.each(["EMPLOYEE", "WARDEN"])(
    "removes only the selected association as %s",
    async (role) => {
      tokenMock.mockResolvedValue({ uid: "staff-uid", role });
      const response = await removeMenu();

      expect(response.status).toBe(204);
      expect(response.text).toBe("");
      expect(writes()).toHaveLength(1);
      expect(writes()[0]).toEqual([
        expect.stringContaining("DELETE FROM meal_slot_menu WHERE id = $1"),
        [assignment.id],
      ]);
      expect(clientQuery).toHaveBeenCalledWith("COMMIT");
      expect(clientQuery).not.toHaveBeenCalledWith("ROLLBACK");
      expect(pool.query).not.toHaveBeenCalled();
      expect(release).toHaveBeenCalledTimes(1);
    },
  );

  it("allows removal one millisecond before the slot starts", async () => {
    slotStart = "2030-01-15T12:00:00.001";
    expect((await removeMenu()).status).toBe(204);
  });

  it.each([
    { name: "unknown slot", error: "Slot not found." },
    { name: "missing association", error: "No menu assigned to this slot." },
  ])("returns 404 for $name", async ({ name, error }) => {
    missingSlot = name === "unknown slot";
    missingAssignment = name === "missing association";
    const response = await removeMenu();

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ code: "NOT_FOUND", error });
    expect(writes()).toEqual([]);
    expectRolledBack();
  });

  it.each(["2030-01-15T11:59:59.999", "2030-01-15T12:00:00.000"])(
    "rejects a slot starting at %s",
    async (start) => {
      slotStart = start;
      const response = await removeMenu();

      expect(response.status).toBe(409);
      expect(response.body.code).toBe("CONFLICT");
      expect(writes()).toEqual([]);
      expectRolledBack();
    },
  );

  it("rechecks the deadline after waiting for the association lock", async () => {
    slotStart = "2030-01-15T12:00:01";
    startsDuringWait = true;
    const response = await removeMenu();

    expect(response.status).toBe(409);
    expect(writes()).toEqual([]);
    expectRolledBack();
  });

  it("maps invalid slot identifiers to 400 and rolls back", async () => {
    clientQuery.mockResolvedValueOnce({ rows: [] });
    clientQuery.mockRejectedValueOnce({ code: "22P02" });
    const response = await removeMenu();

    expect(response.status).toBe(400);
    expect(writes()).toEqual([]);
    expectRolledBack();
  });

  it.each(["lookup", "delete", "commit"] as const)(
    "rolls back a %s failure",
    async (step) => {
      failure = step;
      const response = await removeMenu();

      expect(response.status).toBe(500);
      expect(response.body.code).toBe("INTERNAL_SERVER_ERROR");
      expect(clientQuery).toHaveBeenCalledWith("ROLLBACK");
      expect(release).toHaveBeenCalledTimes(1);
      if (step !== "commit")
        expect(clientQuery).not.toHaveBeenCalledWith("COMMIT");
    },
  );

  it("discards the connection when rollback fails", async () => {
    failure = "delete";
    rollbackFails = true;
    expect((await removeMenu()).status).toBe(500);
    expect(release).toHaveBeenCalledTimes(1);
    expect(release).toHaveBeenCalledWith(true);
  });

  it("handles connection failure without attempting rollback", async () => {
    connectMock.mockRejectedValueOnce(new Error("Connection failed"));
    expect((await removeMenu()).status).toBe(500);
    expect(clientQuery).not.toHaveBeenCalled();
    expect(release).not.toHaveBeenCalled();
  });

  it("requires authentication", async () => {
    expect((await request(app).delete(endpoint)).status).toBe(401);
    expect(connectMock).not.toHaveBeenCalled();
  });

  it("rejects hikers before connecting", async () => {
    tokenMock.mockResolvedValue({ uid: "hiker-uid", role: "HIKER" });
    expect((await removeMenu()).status).toBe(403);
    expect(connectMock).not.toHaveBeenCalled();
  });
});
