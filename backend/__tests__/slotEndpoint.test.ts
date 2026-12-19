import { PoolClient } from "pg";
import request from "supertest";
import app from "../app";
import { pool } from "../connections/PostgreSQL/database";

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

const slotId = "aaaaaaaa-0001-0001-0001-000000000001";
const tableId = "bbbbbbbb-0001-0001-0001-000000000001";
const testDate = "2026-11-20";

const validSlot = {
  id: slotId,
  date: testDate,
  starts_at: "12:00:00",
  ends_at: "13:30:00",
  created_at: new Date().toISOString(),
};

const validSlotRequest = {
  date: testDate,
  starts_at: "12:00",
  ends_at: "13:30",
};

describe("POST /api/v1/slots (Create Slot)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("creates a new meal slot with flexible times", async () => {
    poolQuery.mockResolvedValueOnce({ rows: [validSlot] } as never);

    const response = await request(app)
      .post("/api/v1/slots")
      .send(validSlotRequest);

    expect(response.status).toBe(201);
    expect(response.body).toEqual(validSlot);
    expect(poolQuery).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO meal_slot"),
      [
        validSlotRequest.date,
        validSlotRequest.starts_at,
        validSlotRequest.ends_at,
      ],
    );
  });

  it.each([
    [{ ...validSlotRequest, date: undefined }, "date is required"],
    [{ ...validSlotRequest, starts_at: undefined }, "starts_at is required"],
    [{ ...validSlotRequest, ends_at: undefined }, "ends_at is required"],
  ])("rejects slot creation with missing fields", async (body, error) => {
    const response = await request(app).post("/api/v1/slots").send(body);
    expect(response.status).toBe(400);
    expect(response.body).toEqual({ code: "INVALID_REQUEST", error });
    expect(poolQuery).not.toHaveBeenCalled();
  });

  it("returns 409 Conflict if slot already exists (unique constraint violation)", async () => {
    poolQuery.mockRejectedValueOnce({ code: "23505" } as never);

    const response = await request(app)
      .post("/api/v1/slots")
      .send(validSlotRequest);

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      code: "CONFLICT",
      error: "Slot already exists",
    });
  });

  it("returns 500 on unexpected database failure", async () => {
    const consoleSpy = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});
    poolQuery.mockRejectedValueOnce(new Error("DB error") as never);

    const response = await request(app)
      .post("/api/v1/slots")
      .send(validSlotRequest);

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      code: "INTERNAL_SERVER_ERROR",
      error: "Unable to create the meal slot.",
    });
    consoleSpy.mockRestore();
  });
});

describe("GET /api/v1/slots", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("retrieves all meal slots", async () => {
    poolQuery.mockResolvedValueOnce({ rows: [validSlot] } as never);

    const response = await request(app).get("/api/v1/slots");

    expect(response.status).toBe(200);
    expect(response.body).toEqual([validSlot]);
    expect(poolQuery).toHaveBeenCalledWith(
      expect.stringContaining(
        "SELECT * FROM meal_slot ORDER BY created_at ASC",
      ),
    );
  });
});

describe("GET /api/v1/slots/upcoming", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("retrieves meal slots from today onwards", async () => {
    poolQuery.mockResolvedValueOnce({ rows: [validSlot] } as never);

    const response = await request(app).get("/api/v1/slots/upcoming");

    expect(response.status).toBe(200);
    expect(response.body).toEqual([validSlot]);
    expect(poolQuery).toHaveBeenCalledWith(
      expect.stringContaining(
        "SELECT * FROM meal_slot WHERE date >= CURRENT_DATE ORDER BY created_at ASC",
      ),
    );
  });

  it("returns 500 on unexpected database failure", async () => {
    const consoleSpy = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});
    try {
      poolQuery.mockRejectedValueOnce(new Error("DB error") as never);

      const response = await request(app).get("/api/v1/slots/upcoming");

      expect(response.status).toBe(500);
      expect(response.body).toEqual({
        code: "INTERNAL_SERVER_ERROR",
        error: "Unable to retrieve upcoming meal slots.",
      });
      expect(consoleSpy).toHaveBeenCalled();
    } finally {
      consoleSpy.mockRestore();
    }
  });
});

describe("GET /api/v1/slots/:id", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("retrieves a meal slot by ID", async () => {
    poolQuery.mockResolvedValueOnce({ rows: [validSlot] } as never);

    const response = await request(app).get(`/api/v1/slots/${slotId}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(validSlot);
    expect(poolQuery).toHaveBeenCalledWith(
      expect.stringContaining("WHERE id = $1"),
      [slotId],
    );
  });

  it("returns 404 when slot does not exist", async () => {
    poolQuery.mockResolvedValueOnce({ rows: [] } as never);

    const response = await request(app).get(`/api/v1/slots/${slotId}`);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      code: "NOT_FOUND",
      error: "Slot not found",
    });
  });
});

describe("GET /api/v1/slots/:id/details (Configuration Reuse)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns slot details along with assigned tables and remaining capacity", async () => {
    const slotDetails = {
      slot: validSlot,
      tables: [
        {
          id: tableId,
          table_number: 1,
          capacity: 4,
          booked_seats: 1,
          available_seats: 3,
        },
      ],
    };

    // First query checks slot, second query retrieves tables
    poolQuery
      .mockResolvedValueOnce({ rows: [validSlot] } as never)
      .mockResolvedValueOnce({ rows: slotDetails.tables } as never);

    const response = await request(app).get(`/api/v1/slots/${slotId}/details`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(slotDetails);
  });

  it("returns 404 when retrieving details of a non-existent slot", async () => {
    poolQuery.mockResolvedValueOnce({ rows: [] } as never);

    const response = await request(app).get(`/api/v1/slots/${slotId}/details`);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      code: "NOT_FOUND",
      error: "Slot not found",
    });
  });
});

describe("POST /api/v1/slots/:id/tables (Assign Table to Slot)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("adds an active dining table to a meal slot", async () => {
    // 1. slot exists, 2. table exists and is active, 3. insert succeeds
    poolQuery
      .mockResolvedValueOnce({ rows: [{ id: slotId }] } as never)
      .mockResolvedValueOnce({
        rows: [{ id: tableId, is_active: true }],
      } as never)
      .mockResolvedValueOnce({ rows: [] } as never);

    const response = await request(app)
      .post(`/api/v1/slots/${slotId}/tables`)
      .send({ dining_table_id: tableId });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      message: "Table added to slot",
      meal_slot_id: slotId,
      dining_table_id: tableId,
    });
    expect(poolQuery).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO slot_table"),
      [slotId, tableId],
    );
  });

  it("returns 400 if dining_table_id is missing", async () => {
    const response = await request(app)
      .post(`/api/v1/slots/${slotId}/tables`)
      .send({});

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      code: "INVALID_REQUEST",
      error: "dining_table_id is required",
    });
  });

  it("returns 404 if the slot is not found", async () => {
    poolQuery.mockResolvedValueOnce({ rows: [] } as never);

    const response = await request(app)
      .post(`/api/v1/slots/${slotId}/tables`)
      .send({ dining_table_id: tableId });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      code: "NOT_FOUND",
      error: "Slot not found",
    });
  });

  it("returns 404 if the table is not found or is inactive", async () => {
    poolQuery
      .mockResolvedValueOnce({ rows: [{ id: slotId }] } as never)
      .mockResolvedValueOnce({ rows: [] } as never); // Inactive or not found

    const response = await request(app)
      .post(`/api/v1/slots/${slotId}/tables`)
      .send({ dining_table_id: tableId });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      code: "NOT_FOUND",
      error: "Table not found or inactive",
    });
  });
});

describe("DELETE /api/v1/slots/:id/tables/:tableId (Remove Table from Slot)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("successfully removes a table from a slot when no active reservations exist", async () => {
    // 1. no active reservations, 2. delete query returns rowCount: 1
    poolQuery
      .mockResolvedValueOnce({ rows: [] } as never)
      .mockResolvedValueOnce({ rowCount: 1 } as never);

    const response = await request(app).delete(
      `/api/v1/slots/${slotId}/tables/${tableId}`,
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ message: "Table removed from slot" });
  });

  it("returns 409 Conflict if active reservations exist for the table on that slot", async () => {
    poolQuery.mockResolvedValueOnce({
      rows: [{ meal_reservation_id: "res-1" }],
    } as never);

    const response = await request(app).delete(
      `/api/v1/slots/${slotId}/tables/${tableId}`,
    );

    expect(response.status).toBe(409);
    expect(response.body.error).toMatch(/active reservations exist/i);
  });

  it("returns 404 if table was not associated with this slot", async () => {
    poolQuery
      .mockResolvedValueOnce({ rows: [] } as never)
      .mockResolvedValueOnce({ rowCount: 0 } as never);

    const response = await request(app).delete(
      `/api/v1/slots/${slotId}/tables/${tableId}`,
    );

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      code: "NOT_FOUND",
      error: "Table not associated with this slot",
    });
  });
});

describe("DELETE /api/v1/slots/:id (Delete Slot)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("successfully deletes a slot", async () => {
    poolQuery.mockResolvedValueOnce({ rowCount: 1 } as never);

    const response = await request(app).delete(`/api/v1/slots/${slotId}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ message: "Slot deleted successfully" });
  });

  it("returns 404 when deleting a non-existent slot", async () => {
    poolQuery.mockResolvedValueOnce({ rowCount: 0 } as never);

    const response = await request(app).delete(`/api/v1/slots/${slotId}`);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      code: "NOT_FOUND",
      error: "Slot not found",
    });
  });
});

describe("POST /api/v1/slots/repeat-week (Repeat Weekly Schedule)", () => {
  const clientQuery = jest.fn();
  const release = jest.fn();
  const client = { query: clientQuery, release };
  const connectSpy = jest.spyOn(pool, "connect");

  beforeEach(() => {
    jest.clearAllMocks();
    connectSpy.mockImplementation(() =>
      Promise.resolve(client as unknown as PoolClient),
    );
  });

  it("replicates source week slots and active table assignments across multiple target weeks", async () => {
    const sourceSlots = [
      {
        id: "slot-mon",
        date: "2026-12-14",
        starts_at: "12:00:00",
        ends_at: "14:00:00",
        table_ids: [tableId],
      },
      {
        id: "slot-wed",
        date: "2026-12-16",
        starts_at: "19:00:00",
        ends_at: "21:00:00",
        table_ids: [],
      },
    ];
    let insertCounter = 0;
    clientQuery.mockImplementation(
      async (sql: string, params: unknown[] = []) => {
        if (sql.includes("FROM meal_slot ms") && sql.includes("ARRAY_AGG")) {
          return { rows: sourceSlots };
        }
        if (sql.includes("FOR UPDATE OF ms")) {
          return { rows: [] };
        }
        if (sql.includes("INSERT INTO meal_slot")) {
          insertCounter += 1;
          return {
            rows: [
              {
                id: `created-${insertCounter}`,
                date: params[0],
                starts_at: params[1],
                ends_at: params[2],
                created_at: "2026-12-14T18:00:00.000Z",
              },
            ],
          };
        }
        return { rows: [] };
      },
    );

    const response = await request(app)
      .post("/api/v1/slots/repeat-week")
      .send({
        source_week_start: "2026-12-14",
        target_week_starts: ["2026-12-21", "2026-12-28"],
      });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      source_week_start: "2026-12-14",
      target_week_starts: ["2026-12-21", "2026-12-28"],
      replaced_slots_count: 0,
      created_slots: [
        {
          id: "created-1",
          date: "2026-12-21",
          starts_at: "12:00:00",
          ends_at: "14:00:00",
          created_at: "2026-12-14T18:00:00.000Z",
        },
        {
          id: "created-2",
          date: "2026-12-23",
          starts_at: "19:00:00",
          ends_at: "21:00:00",
          created_at: "2026-12-14T18:00:00.000Z",
        },
        {
          id: "created-3",
          date: "2026-12-28",
          starts_at: "12:00:00",
          ends_at: "14:00:00",
          created_at: "2026-12-14T18:00:00.000Z",
        },
        {
          id: "created-4",
          date: "2026-12-30",
          starts_at: "19:00:00",
          ends_at: "21:00:00",
          created_at: "2026-12-14T18:00:00.000Z",
        },
      ],
    });
    expect(clientQuery).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO slot_table"),
      ["created-1", tableId],
    );
    expect(clientQuery).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO slot_table"),
      ["created-3", tableId],
    );
    expect(clientQuery).toHaveBeenCalledWith("COMMIT");
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("replaces an existing target schedule when it has no confirmed reservations", async () => {
    const sourceSlots = [
      {
        id: "slot-mon",
        date: "2026-12-14",
        starts_at: "12:00:00",
        ends_at: "14:00:00",
        table_ids: [],
      },
    ];
    clientQuery.mockImplementation(
      async (sql: string, params: unknown[] = []) => {
        if (sql.includes("FROM meal_slot ms") && sql.includes("ARRAY_AGG")) {
          return { rows: sourceSlots };
        }
        if (sql.includes("FOR UPDATE OF ms")) {
          return { rows: [{ id: "old-slot-1" }, { id: "old-slot-2" }] };
        }
        if (sql.includes("FROM meal_reservation mr")) {
          return { rows: [] };
        }
        if (sql.includes("INSERT INTO meal_slot")) {
          return {
            rows: [
              {
                id: "new-slot-1",
                date: params[0],
                starts_at: params[1],
                ends_at: params[2],
                created_at: "2026-12-14T18:00:00.000Z",
              },
            ],
          };
        }
        return { rows: [] };
      },
    );

    const response = await request(app)
      .post("/api/v1/slots/repeat-week")
      .send({
        source_week_start: "2026-12-14",
        target_week_starts: ["2026-12-21"],
      });

    expect(response.status).toBe(201);
    expect(response.body.replaced_slots_count).toBe(2);
    expect(clientQuery).toHaveBeenCalledWith(
      expect.stringContaining("DELETE FROM slot_table"),
      [["old-slot-1", "old-slot-2"]],
    );
    expect(clientQuery).toHaveBeenCalledWith(
      expect.stringContaining("DELETE FROM meal_slot"),
      [["old-slot-1", "old-slot-2"]],
    );
    expect(clientQuery).toHaveBeenCalledWith("COMMIT");
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("returns 409 Conflict and rolls back when a target week has confirmed reservations", async () => {
    clientQuery.mockImplementation(async (sql: string) => {
      if (sql.includes("FROM meal_slot ms") && sql.includes("ARRAY_AGG")) {
        return {
          rows: [
            {
              id: "slot-mon",
              date: "2026-12-14",
              starts_at: "12:00:00",
              ends_at: "14:00:00",
              table_ids: [],
            },
          ],
        };
      }
      if (sql.includes("FOR UPDATE OF ms")) {
        return { rows: [{ id: "occupied-slot" }] };
      }
      if (sql.includes("FROM meal_reservation mr")) {
        return { rows: [{ id: "res-1" }] };
      }
      return { rows: [] };
    });

    const response = await request(app)
      .post("/api/v1/slots/repeat-week")
      .send({
        source_week_start: "2026-12-14",
        target_week_starts: ["2026-12-21", "2026-12-28"],
      });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      code: "CONFLICT",
      error:
        "Cannot replace existing schedule: confirmed reservations exist in the target week(s)",
    });
    expect(clientQuery).toHaveBeenCalledWith("ROLLBACK");
    expect(clientQuery).not.toHaveBeenCalledWith(
      expect.stringContaining("DELETE FROM meal_slot"),
      expect.anything(),
    );
    expect(clientQuery).not.toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO meal_slot"),
      expect.anything(),
    );
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("returns 404 and rolls back when the source week has no slots", async () => {
    clientQuery.mockResolvedValue({ rows: [] });

    const response = await request(app)
      .post("/api/v1/slots/repeat-week")
      .send({
        source_week_start: "2026-12-14",
        target_week_starts: ["2026-12-21"],
      });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      code: "NOT_FOUND",
      error: "No meal slots found for the source week",
    });
    expect(clientQuery).toHaveBeenCalledWith("ROLLBACK");
    expect(release).toHaveBeenCalledTimes(1);
  });

  it.each([
    [{ target_week_starts: ["2026-12-21"] }, "source_week_start is required"],
    [
      { source_week_start: "2026-02-30", target_week_starts: ["2026-12-21"] },
      "source_week_start must be a valid date in YYYY-MM-DD format",
    ],
    [
      { source_week_start: "2026-12-14", target_week_starts: [] },
      "target_week_starts must be a non-empty array",
    ],
    [
      {
        source_week_start: "2026-12-14",
        target_week_starts: ["2026-12-16"],
      },
      "Target week cannot overlap the source week",
    ],
    [
      {
        source_week_start: "2026-12-14",
        target_week_starts: ["2026-12-21", "2026-12-21"],
      },
      "Target weeks must not overlap or contain duplicates",
    ],
  ])(
    "rejects invalid schedule repeat payload before DB queries",
    async (body, error) => {
      const response = await request(app)
        .post("/api/v1/slots/repeat-week")
        .send(body);

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ code: "INVALID_REQUEST", error });
      expect(connectSpy).not.toHaveBeenCalled();
    },
  );

  it("returns 500 and rolls back on unexpected database failure", async () => {
    const consoleSpy = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});
    clientQuery.mockImplementation(async (sql: string) => {
      if (sql === "BEGIN") return { rows: [] };
      if (sql === "ROLLBACK") return { rows: [] };
      throw new Error("DB error");
    });

    const response = await request(app)
      .post("/api/v1/slots/repeat-week")
      .send({
        source_week_start: "2026-12-14",
        target_week_starts: ["2026-12-21"],
      });

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      code: "INTERNAL_SERVER_ERROR",
      error: "Unable to repeat the weekly schedule.",
    });
    expect(clientQuery).toHaveBeenCalledWith("ROLLBACK");
    expect(release).toHaveBeenCalledTimes(1);
    consoleSpy.mockRestore();
  });
});
