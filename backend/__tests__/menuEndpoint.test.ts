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

const queryMock = pool.query as jest.Mock;
const tokenMock = adminAuth.verifyIdToken as jest.Mock;
const endpoint = "/api/v1/menus";
const content = "<p><strong>Soup</strong> with <em>bread</em></p>";
const menu = {
  id: "bbbbbbbb-0001-0001-0001-000000000001",
  content,
  created_at: "2030-01-15T12:00:00.000Z",
};

function authorizedRequest(method: "get" | "post") {
  return request(app)
    [method](endpoint)
    .set("Authorization", "Bearer staff-token");
}

// Keep the real routes, authentication middleware and sanitizer in these tests
describe("Menu catalog endpoints", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(console, "error").mockImplementation(() => {});
    tokenMock.mockResolvedValue({ uid: "staff-uid", role: "EMPLOYEE" });
    queryMock.mockResolvedValue({ rows: [menu] });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("GET /api/v1/menus", () => {
    it.each(["EMPLOYEE", "WARDEN"])(
      "returns reusable menus for %s",
      async (role) => {
        tokenMock.mockResolvedValue({ uid: "staff-uid", role });
        const response = await authorizedRequest("get");

        expect(response.status).toBe(200);
        expect(response.body).toEqual([menu]);
        expect(pool.connect).not.toHaveBeenCalled();
      },
    );

    it("returns an empty array when no menus exist", async () => {
      queryMock.mockResolvedValueOnce({ rows: [] });
      const response = await authorizedRequest("get");

      expect(response.status).toBe(200);
      expect(response.body).toEqual([]);
    });

    it("returns 500 if retrieving menus fails", async () => {
      queryMock.mockRejectedValueOnce(new Error("Database unavailable"));
      const response = await authorizedRequest("get");

      expect(response.status).toBe(500);
      expect(response.body).toEqual({
        code: "INTERNAL_SERVER_ERROR",
        error: "Unable to retrieve menus.",
      });
    });
  });

  describe("POST /api/v1/menus", () => {
    it.each(["EMPLOYEE", "WARDEN"])(
      "creates a standalone menu for %s",
      async (role) => {
        tokenMock.mockResolvedValue({ uid: "staff-uid", role });
        const response = await authorizedRequest("post").send({
          content: `  ${content}  `,
        });

        expect(response.status).toBe(201);
        expect(response.body).toEqual(menu);
        expect(queryMock).toHaveBeenCalledTimes(1);
        expect(queryMock).toHaveBeenCalledWith(
          expect.stringContaining("INSERT INTO menu (content)"),
          [content],
        );
        expect(pool.connect).not.toHaveBeenCalled();
      },
    );

    it("stores and returns sanitized content", async () => {
      queryMock.mockImplementationOnce(
        async (_sql: string, values: string[]) => ({
          rows: [{ ...menu, content: values[0] }],
        }),
      );
      const response = await authorizedRequest("post").send({
        content:
          '<script>alert(1)</script><p onclick="alert(1)"><strong>Soup</strong></p>',
      });

      expect(response.status).toBe(201);
      expect(response.body.content).toBe("<p><strong>Soup</strong></p>");
      expect(queryMock).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO menu (content)"),
        ["<p><strong>Soup</strong></p>"],
      );
    });

    it.each([
      { name: "missing content", body: {} },
      { name: "null content", body: { content: null } },
      { name: "numeric content", body: { content: 123 } },
      { name: "blank content", body: { content: "   " } },
      { name: "empty editor", body: { content: "<p><br></p>" } },
      { name: "space entity", body: { content: "<p>&nbsp;</p>" } },
      { name: "invisible text", body: { content: "<p>\u200B\uFEFF</p>" } },
      { name: "script only", body: { content: "<script>alert(1)</script>" } },
      { name: "array body", body: [] },
    ])("rejects $name before querying the database", async ({ body }) => {
      const response = await authorizedRequest("post").send(body);

      expect(response.status).toBe(400);
      expect(response.body.code).toBe("INVALID_REQUEST");
      expect(queryMock).not.toHaveBeenCalled();
      expect(pool.connect).not.toHaveBeenCalled();
    });

    it("returns 500 if inserting the menu fails", async () => {
      queryMock.mockRejectedValueOnce(new Error("Database unavailable"));
      const response = await authorizedRequest("post").send({ content });

      expect(response.status).toBe(500);
      expect(response.body).toEqual({
        code: "INTERNAL_SERVER_ERROR",
        error: "Unable to create the menu.",
      });
    });
  });

  it.each(["get", "post"] as const)(
    "%s requires authentication",
    async (method) => {
      const response = await request(app)[method](endpoint).send({ content });

      expect(response.status).toBe(401);
      expect(queryMock).not.toHaveBeenCalled();
    },
  );

  it.each(["get", "post"] as const)("%s rejects hikers", async (method) => {
    tokenMock.mockResolvedValue({ uid: "hiker-uid", role: "HIKER" });
    const response = await authorizedRequest(method).send({ content });

    expect(response.status).toBe(403);
    expect(queryMock).not.toHaveBeenCalled();
  });
});
