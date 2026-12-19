import request from "supertest";
import app from "../app";
import { adminAuth } from "../config/firebaseAdmin";
import { pool } from "../connections/PostgreSQL/database";

jest.mock("../connections/PostgreSQL/database", () => ({
  pool: { connect: jest.fn(), query: jest.fn() },
}));
jest.mock("../config/firebaseAdmin", () => ({
  adminAuth: { verifyIdToken: jest.fn(), setCustomUserClaims: jest.fn() },
}));

const clientQuery = jest.fn();
const release = jest.fn();
const client = { query: clientQuery, release };
const connectMock = pool.connect as unknown as jest.Mock;
const tokenMock = adminAuth.verifyIdToken as jest.Mock;
const slotId = "aaaaaaaa-0001-0001-0001-000000000001";
const oldAssignmentId = "cccccccc-0001-0001-0001-000000000001";
const menuId = "bbbbbbbb-0001-0001-0001-000000000002";
const endpoint = `/api/v1/slots/${slotId}/menu`;
const now = Date.parse("2030-01-15T12:00:00.000Z");
const content =
  "<p><strong>Edited menu</strong></p><ul><li><p>Soup</p></li></ul>";
const menu = { id: menuId, content, created_at: "2030-01-15T12:00:00.000Z" };
const assignment = {
  id: "cccccccc-0001-0001-0001-000000000002",
  meal_slot_id: slotId,
  assigned_at: "2030-01-15T12:00:00.000Z",
};
let missingSlot: boolean;
let missingAssignment: boolean;
let missingMenu: boolean;
let slotStart: string;
let failure: "" | "delete" | "create" | "associate" | "commit";
let rollbackFails: boolean;
let advanceAt: "" | "assignment" | "menu" | "create";

function patch(body: object = { content }) {
  return request(app)
    .patch(endpoint)
    .set("Authorization", "Bearer staff-token")
    .send(body);
}
function statements(): string[] {
  return clientQuery.mock.calls.map(([sql]: [string]) => sql.trim());
}
function expectRollback() {
  expect(clientQuery).toHaveBeenCalledWith("ROLLBACK");
  expect(release).toHaveBeenCalledTimes(1);
}
function expectNoWrites() {
  expect(
    statements().filter((sql) => /^(DELETE|INSERT|UPDATE) /.test(sql)),
  ).toEqual([]);
}

describe("PATCH /api/v1/slots/:id/menu atomic update", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(Date, "now").mockReturnValue(now);
    jest.spyOn(console, "error").mockImplementation(() => {});
    missingSlot = false;
    missingAssignment = false;
    missingMenu = false;
    slotStart = "2030-01-16T12:00:00";
    failure = "";
    rollbackFails = false;
    advanceAt = "";
    connectMock.mockResolvedValue(client);
    tokenMock.mockResolvedValue({ uid: "staff-uid", role: "EMPLOYEE" });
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
      if (text.startsWith("INSERT INTO menu ")) {
        if (failure === "create") throw new Error("Create failed");
        if (advanceAt === "create")
          jest.spyOn(Date, "now").mockReturnValue(now + 1000);
        return { rows: [menu] };
      }
      if (text.startsWith("INSERT INTO meal_slot_menu")) {
        if (failure === "associate") throw new Error("Association failed");
        return { rows: [assignment] };
      }
      if (text.includes("FROM meal_slot_menu")) {
        if (advanceAt === "assignment")
          jest.spyOn(Date, "now").mockReturnValue(now + 1000);
        return { rows: missingAssignment ? [] : [{ id: oldAssignmentId }] };
      }
      if (text.includes("FROM meal_slot")) {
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
      if (text.includes("FROM menu")) {
        if (advanceAt === "menu")
          jest.spyOn(Date, "now").mockReturnValue(now + 1000);
        return { rows: missingMenu ? [] : [menu] };
      }
      throw new Error("Unexpected query");
    });
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each(["EMPLOYEE", "WARDEN"])(
    "creates and assigns a new menu atomically as %s",
    async (role) => {
      tokenMock.mockResolvedValue({ uid: "staff-uid", role });
      const response = await patch({ content: `  ${content}  ` });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ ...assignment, menu });
      expect(response.body.id).not.toBe(oldAssignmentId);
      const sql = statements();
      const deleted = sql.findIndex((text) =>
        text.startsWith("DELETE FROM meal_slot_menu"),
      );
      const created = sql.findIndex((text) =>
        text.startsWith("INSERT INTO menu "),
      );
      const associated = sql.findIndex((text) =>
        text.startsWith("INSERT INTO meal_slot_menu"),
      );
      expect(sql[0]).toBe("BEGIN");
      expect(deleted).toBeGreaterThan(0);
      expect(created).toBeGreaterThan(deleted);
      expect(associated).toBeGreaterThan(created);
      expect(sql.at(-1)).toBe("COMMIT");
      expect(clientQuery).toHaveBeenCalledWith(
        expect.stringContaining("DELETE FROM meal_slot_menu WHERE id = $1"),
        [oldAssignmentId],
      );
      expect(clientQuery).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO menu (content)"),
        [content],
      );
      expect(clientQuery).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO meal_slot_menu"),
        [slotId, menuId],
      );
      expect(sql.some((text) => text.startsWith("UPDATE menu"))).toBe(false);
      expect(sql.some((text) => text.startsWith("DELETE FROM menu "))).toBe(
        false,
      );
      expect(pool.query).not.toHaveBeenCalled();
      expect(connectMock).toHaveBeenCalledTimes(1);
      expect(release).toHaveBeenCalledTimes(1);
    },
  );

  it("keeps menu_id supported without creating a menu", async () => {
    const response = await patch({ menu_id: menuId });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ...assignment, menu });
    expect(
      statements().some((sql) => sql.startsWith("INSERT INTO menu ")),
    ).toBe(false);
    expect(clientQuery).toHaveBeenCalledWith(
      expect.stringContaining("FOR KEY SHARE"),
      [menuId],
    );
    expect(clientQuery).toHaveBeenCalledWith("COMMIT");
  });

  it.each([
    { name: "no fields", body: {} },
    { name: "both fields", body: { menu_id: menuId, content } },
    { name: "both fields with null ID", body: { menu_id: null, content } },
    { name: "both fields with empty ID", body: { menu_id: "", content } },
    { name: "null content", body: { content: null } },
    { name: "numeric content", body: { content: 123 } },
    { name: "blank content", body: { content: "   " } },
    { name: "blank ID", body: { menu_id: "   " } },
    { name: "numeric ID", body: { menu_id: 123 } },
    { name: "array body", body: [] },
  ])("rejects $name before connecting", async ({ body }) => {
    const response = await patch(body);

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("INVALID_REQUEST");
    expect(connectMock).not.toHaveBeenCalled();
  });

  it.each([{ content }, { menu_id: menuId }])(
    "rejects an unknown slot for %j",
    async (body) => {
      missingSlot = true;
      const response = await patch(body);
      expect(response.status).toBe(404);
      expect(response.body.error).toBe("Slot not found.");
      expectNoWrites();
      expectRollback();
    },
  );

  it.each([{ content }, { menu_id: menuId }])(
    "requires an existing assignment for %j",
    async (body) => {
      missingAssignment = true;
      const response = await patch(body);
      expect(response.status).toBe(404);
      expect(response.body.error).toBe("No menu assigned to this slot.");
      expectNoWrites();
      expectRollback();
    },
  );

  it("rejects an unknown reused menu before deleting the association", async () => {
    missingMenu = true;
    const response = await patch({ menu_id: menuId });
    expect(response.status).toBe(404);
    expect(response.body.error).toBe("Menu not found.");
    expectNoWrites();
    expectRollback();
  });

  it.each([
    { body: { content }, start: "2030-01-15T11:59:59" },
    { body: { content }, start: "2030-01-15T12:00:00" },
    { body: { menu_id: menuId }, start: "2030-01-15T11:59:59" },
    { body: { menu_id: menuId }, start: "2030-01-15T12:00:00" },
  ])("rejects a slot starting at $start", async ({ body, start }) => {
    slotStart = start;
    const response = await patch(body);
    expect(response.status).toBe(409);
    expectNoWrites();
    expectRollback();
  });

  it.each([
    { body: { content }, wait: "assignment" as const },
    { body: { menu_id: menuId }, wait: "menu" as const },
  ])("rechecks the deadline after waiting on $wait", async ({ body, wait }) => {
    slotStart = "2030-01-15T12:00:01";
    advanceAt = wait;
    const response = await patch(body);
    expect(response.status).toBe(409);
    expectNoWrites();
    expectRollback();
  });

  it("rolls back the new menu if the slot starts while it is being created", async () => {
    slotStart = "2030-01-15T12:00:01";
    advanceAt = "create";
    const response = await patch();
    expect(response.status).toBe(409);
    expect(
      statements().some((sql) => sql.startsWith("INSERT INTO menu ")),
    ).toBe(true);
    expect(
      statements().some((sql) => sql.startsWith("INSERT INTO meal_slot_menu")),
    ).toBe(false);
    expectRollback();
  });

  it.each(["delete", "create", "associate", "commit"] as const)(
    "rolls back the entire operation when %s fails",
    async (step) => {
      failure = step;
      const response = await patch();
      expect(response.status).toBe(500);
      expect(response.body.code).toBe("INTERNAL_SERVER_ERROR");
      expectRollback();
      if (step === "associate") {
        expect(
          statements().some((sql) => sql.startsWith("INSERT INTO menu ")),
        ).toBe(true);
        expect(statements()).not.toContain("COMMIT");
      }
    },
  );

  it("discards the connection if rollback fails", async () => {
    failure = "associate";
    rollbackFails = true;
    const response = await patch();
    expect(response.status).toBe(500);
    expect(release).toHaveBeenCalledTimes(1);
    expect(release).toHaveBeenCalledWith(true);
  });

  it("handles connection failure without attempting rollback", async () => {
    connectMock.mockRejectedValueOnce(new Error("Connection failed"));
    const response = await patch();
    expect(response.status).toBe(500);
    expect(clientQuery).not.toHaveBeenCalled();
    expect(release).not.toHaveBeenCalled();
  });

  it("requires authentication", async () => {
    const response = await request(app).patch(endpoint).send({ content });
    expect(response.status).toBe(401);
    expect(connectMock).not.toHaveBeenCalled();
  });

  it("rejects a hiker", async () => {
    tokenMock.mockResolvedValue({ uid: "hiker-uid", role: "HIKER" });
    const response = await patch();
    expect(response.status).toBe(403);
    expect(connectMock).not.toHaveBeenCalled();
  });

  it.each([
    "<p></p>",
    "<p><br></p>",
    "<p>&nbsp;</p>",
    "<p>\u200B\uFEFF</p>",
    "<script>alert(1)</script>",
  ])(
    "rejects empty or removed HTML %s before connecting",
    async (invalidContent) => {
      const response = await patch({ content: invalidContent });

      expect(response.status).toBe(400);
      expect(response.body.code).toBe("INVALID_REQUEST");
      expect(connectMock).not.toHaveBeenCalled();
    },
  );

  it("passes sanitized HTML to the new menu insert", async () => {
    const response = await patch({
      content:
        '<script>alert(1)</script><p onclick="alert(1)"><strong>Soup</strong></p>',
    });

    expect(response.status).toBe(200);
    expect(clientQuery).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO menu (content)"),
      ["<p><strong>Soup</strong></p>"],
    );
  });

  it.each([{ content }, { menu_id: menuId }])(
    "allows an update one millisecond before the start for %j",
    async (body) => {
      slotStart = "2030-01-15T12:00:00.001";
      expect((await patch(body)).status).toBe(200);
      expect(clientQuery).toHaveBeenCalledWith("COMMIT");
    },
  );

  it("maps an invalid slot identifier to 400 and rolls back", async () => {
    clientQuery.mockResolvedValueOnce({ rows: [] });
    clientQuery.mockRejectedValueOnce({ code: "22P02" });
    const response = await patch();

    expect(response.status).toBe(400);
    expectNoWrites();
    expectRollback();
  });

  it("maps an invalid reused menu identifier to 400 without deleting the association", async () => {
    clientQuery.mockResolvedValueOnce({ rows: [] });
    clientQuery.mockResolvedValueOnce({
      rows: [{ id: slotId, date: "2030-01-16", starts_at: "12:00:00" }],
    });
    clientQuery.mockResolvedValueOnce({ rows: [{ id: oldAssignmentId }] });
    clientQuery.mockRejectedValueOnce({ code: "22P02" });
    const response = await patch({ menu_id: "invalid" });

    expect(response.status).toBe(400);
    expectNoWrites();
    expectRollback();
  });
});
