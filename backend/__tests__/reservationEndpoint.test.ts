import { PoolClient } from "pg";
import request from "supertest";
import app from "../app";
import { pool } from "../connections/PostgreSQL/database";
import { ReservationAllergensDTO } from "../models/dto/ReservationAllergensDTO";
import {
  sendReservationConfirmation,
  sendReservationUpdate,
} from "../services/emailService";
import { AllergenType } from "../types/AllergensType";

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
    res.locals.user = { uid: "test-uid", role: "HIKER" };
    next();
  },
}));

jest.mock("../middleware/authorizeRole", () => ({
  authorizeRole: () => (_req: any, _res: any, next: any) => next(),
}));

jest.mock("../services/emailService", () => ({
  sendReservationConfirmation: jest.fn().mockResolvedValue(undefined),
  sendReservationUpdate: jest.fn().mockResolvedValue(undefined),
}));

const clientQuery = jest.fn();
const release = jest.fn();
const client = { query: clientQuery, release };
const connectSpy = jest.spyOn(pool, "connect");
const poolQuery = jest.spyOn(pool, "query");

const slotId = "aaaaaaaa-0001-0001-0001-000000000001";
const hikerId = "f2693a0f-0a2c-4402-a771-481f4a1f4ea8";
const tableId = "bbbbbbbb-0001-0001-0001-000000000001";
const futureDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000)
  .toISOString()
  .slice(0, 10);
// Columns returned by meal_reservation itself, without the slot's timestamps.
const reservationRow = {
  id: "cccccccc-0001-0001-0001-000000000001",
  hiker_id: hikerId,
  meal_slot_id: slotId,
  party_size: 3,
  status: "CONFIRMED",
  preferences: null,
};

const slotTimes = {
  meal_slot_date: futureDate,
  meal_slot_starts_at: "18:00:00",
  meal_slot_ends_at: "19:00:00",
};

const reservation = {
  ...reservationRow,
  allergens: [],
  starts_at: `${futureDate}T18:00:00.000Z`,
  ends_at: `${futureDate}T19:00:00.000Z`,
};

const validRequest = {
  hiker_id: hikerId,
  meal_slot_id: slotId,
  party_size: reservation.party_size,
};

type AvailableTable = {
  dining_table_id: string;
  table_number?: number;
  capacity: number;
  booked: number;
  free: number;
};

const hikerRow = {
  id: hikerId,
  firebase_uid: "test-uid",
  name: "Mario",
  surname: "Rossi",
  email: "mario@example.com",
  role: "HIKER",
  mobile_number: "+391234567890",
};

const slotRow = {
  id: slotId,
  date: futureDate,
  starts_at: "18:00:00",
  ends_at: "19:00:00",
};

const availableTable: AvailableTable = {
  dining_table_id: tableId,
  table_number: 1,
  capacity: 4,
  booked: 0,
  free: 4,
};

const allergenGroups: ReservationAllergensDTO[] = [
  { people_count: 2, allergens: [AllergenType.MILK, AllergenType.SULPHITES] },
  { people_count: 1, allergens: [AllergenType.LUPIN, AllergenType.MILK] },
];

function configureAvailableSlotAndTables(
  tables: AvailableTable[] = [availableTable],
) {
  clientQuery.mockImplementation(
    async (sql: string, params: unknown[] = []) => {
      if (sql.includes("FROM meal_slot")) {
        return { rows: [slotRow] };
      }
      if (sql.includes("WHERE hiker_id = $1 AND meal_slot_id = $2")) {
        return { rows: [] };
      }
      if (sql.includes("FROM slot_table st")) {
        return { rows: tables };
      }
      if (sql.includes("INSERT INTO meal_reservation")) {
        return {
          rows: [{ ...reservationRow, preferences: params[3] ?? null }],
        };
      }
      return { rows: [] };
    },
  );
}

function configureReservationUpdate({
  groups = [],
  preferences = null,
  failAllergenInsert = false,
}: {
  groups?: ReservationAllergensDTO[];
  preferences?: string | null;
  failAllergenInsert?: boolean;
} = {}) {
  // The controller resolves the authenticated user and checks ownership first.
  poolQuery
    .mockResolvedValueOnce({ rows: [hikerRow] } as never)
    .mockResolvedValueOnce({
      rows: [
        {
          ...reservationRow,
          ...slotTimes,
          preferences,
          allergens: groups,
          tables: [],
        },
      ],
    } as never);
  clientQuery.mockImplementation(
    async (sql: string, params: unknown[] = []) => {
      if (sql.includes("SELECT mr.*")) {
        return { rows: [{ ...reservationRow, ...slotTimes, preferences }] };
      }
      if (
        sql.trim().startsWith("SELECT") &&
        sql.includes("FROM meal_reservation_allergens")
      ) {
        return { rows: groups };
      }
      if (sql.includes("FROM slot_table st")) {
        return {
          rows: [availableTable],
        };
      }
      if (sql.includes("UPDATE meal_reservation")) {
        return {
          rows: [
            {
              ...reservationRow,
              party_size: params[0],
              preferences: params[1] ?? preferences,
              meal_slot_id: params[3] ?? reservationRow.meal_slot_id,
            },
          ],
        };
      }
      if (
        failAllergenInsert &&
        sql.includes("INSERT INTO meal_reservation_allergens")
      ) {
        throw Object.assign(new Error("Simulated allergen insert failure"), {
          code: "23514",
        });
      }
      return { rows: [] };
    },
  );
}

beforeEach(() => {
  jest.resetAllMocks();
  // User lookups use pool.query; transactional booking queries use clientQuery.
  poolQuery.mockImplementation(async (sql: string) => {
    if (sql.includes('FROM "user"')) {
      return { rows: [hikerRow] } as never;
    }
    throw new Error("Unexpected pool query in reservation test: " + sql);
  });
  connectSpy.mockImplementation(() =>
    Promise.resolve(client as unknown as PoolClient),
  );
  jest.mocked(sendReservationConfirmation).mockResolvedValue(undefined);
  jest.mocked(sendReservationUpdate).mockResolvedValue(undefined);
});

describe("POST /api/v1/reservations", () => {
  it("books an available table for the requested party size", async () => {
    configureAvailableSlotAndTables([
      { dining_table_id: "table-large", capacity: 6, booked: 0, free: 6 },
      availableTable,
    ]);

    const response = await request(app)
      .post("/api/v1/reservations")
      .send(validRequest);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      reservation,
      tables: [
        { dining_table_id: tableId, seats_assigned: 3, table_number: 1 },
      ],
    });
    expect(clientQuery).toHaveBeenCalledWith(
      expect.stringMatching(
        /INSERT INTO meal_reservation\s+\(hiker_id, meal_slot_id, party_size, status, preferences, created_at\)/,
      ),
      [hikerId, slotId, reservation.party_size, null],
    );
    expect(clientQuery).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO reservation_table"),
      [reservation.id, tableId, 3],
    );
    expect(clientQuery).toHaveBeenCalledWith("COMMIT");
    expect(release).toHaveBeenCalledTimes(1);
  });

  it.each([
    [{ ...validRequest, hiker_id: undefined }, "hiker_id is required"],
    [{ ...validRequest, meal_slot_id: undefined }, "meal_slot_id is required"],
    [
      { ...validRequest, party_size: 0 },
      "party_size must be a positive integer",
    ],
  ])("rejects an invalid booking request", async (body, error) => {
    const response = await request(app).post("/api/v1/reservations").send(body);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ code: "INVALID_REQUEST", error });
    expect(connectSpy).not.toHaveBeenCalled();
  });

  it("returns 404 when the selected slot does not exist", async () => {
    clientQuery.mockResolvedValue({ rows: [] });

    const response = await request(app)
      .post("/api/v1/reservations")
      .send(validRequest);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      code: "NOT_FOUND",
      error: "Slot not found",
    });
    expect(clientQuery).toHaveBeenCalledTimes(1);
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("rejects a duplicate confirmed reservation for the same slot", async () => {
    clientQuery.mockImplementation(async (sql: string) => {
      if (sql.includes("FROM meal_slot")) {
        return {
          rows: [slotRow],
        };
      }

      return { rows: [{ id: reservation.id }] };
    });

    const response = await request(app)
      .post("/api/v1/reservations")
      .send(validRequest);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      code: "INVALID_REQUEST",
      error: "You already have a confirmed reservation for this slot",
    });
    expect(clientQuery).not.toHaveBeenCalledWith("BEGIN");
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("rolls back when the available seats cannot fit the party", async () => {
    configureAvailableSlotAndTables([
      { dining_table_id: tableId, capacity: 2, booked: 1, free: 1 },
    ]);

    const response = await request(app)
      .post("/api/v1/reservations")
      .send(validRequest);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      code: "INVALID_REQUEST",
      error: "Not enough seats available for this slot",
    });
    expect(clientQuery).toHaveBeenCalledWith("ROLLBACK");
    expect(clientQuery).not.toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO meal_reservation"),
      expect.anything(),
    );
    expect(release).toHaveBeenCalledTimes(1);
  });

  test("6. triggers confirmation email post-commit when reservation succeeds", async () => {
    configureAvailableSlotAndTables();

    const response = await request(app)
      .post("/api/v1/reservations")
      .send(validRequest);

    expect(response.status).toBe(201);
    expect(sendReservationConfirmation).toHaveBeenCalledTimes(1);
    expect(sendReservationConfirmation).toHaveBeenCalledWith(
      "mario@example.com",
      expect.objectContaining({
        hikerName: "Mario",
        date: futureDate,
        startsAt: "18:00",
        endsAt: "19:00",
        partySize: 3,
      }),
    );
    const commitIndex = clientQuery.mock.calls.findIndex(
      ([sql]) => sql === "COMMIT",
    );
    expect(commitIndex).toBeGreaterThanOrEqual(0);
    expect(clientQuery.mock.invocationCallOrder[commitIndex]).toBeLessThan(
      jest.mocked(sendReservationConfirmation).mock.invocationCallOrder[0],
    );
  });

  test("7. fault tolerance: reservation succeeds even if email service throws an error", async () => {
    const consoleSpy = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});
    try {
      configureAvailableSlotAndTables();

      (sendReservationConfirmation as jest.Mock).mockRejectedValueOnce(
        new Error("SMTP service unreachable"),
      );

      const response = await request(app)
        .post("/api/v1/reservations")
        .send(validRequest);

      expect(response.status).toBe(201);
      expect(response.body.reservation).toBeDefined();
      expect(sendReservationConfirmation).toHaveBeenCalledTimes(1);
      expect(consoleSpy).toHaveBeenCalled();
    } finally {
      consoleSpy.mockRestore();
    }
  });
});

describe("GET /api/v1/slots/available", () => {
  it("returns available slots and their table availability", async () => {
    const availableSlots = [
      {
        meal_slot_id: slotId,
        date: futureDate,
        starts_at: "18:00:00",
        ends_at: "19:00:00",
        active_tables_count: 1,
        total_capacity: 4,
        total_booked: 1,
        available_seats: 3,
        dining_tables: [
          {
            id: tableId,
            table_number: 1,
            capacity: 4,
            booked_seats: 1,
            available_seats: 3,
          },
        ],
      },
    ];
    poolQuery.mockResolvedValueOnce({ rows: availableSlots } as never);

    const response = await request(app).get("/api/v1/slots/available");

    expect(response.status).toBe(200);
    expect(response.body).toEqual(availableSlots);
    expect(poolQuery).toHaveBeenCalledWith(
      expect.stringContaining("AS available_seats"),
    );
  });

  it("returns 404 when no available slots are found", async () => {
    poolQuery.mockResolvedValueOnce({ rows: [] } as never);

    const response = await request(app).get("/api/v1/slots/available");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      code: "NOT_FOUND",
      error: "No meal slots with active dining tables were found.",
    });
  });

  it("returns 500 when retrieving available slots fails", async () => {
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    poolQuery.mockRejectedValueOnce(new Error("database unavailable") as never);

    const response = await request(app).get("/api/v1/slots/available");

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      code: "INTERNAL_SERVER_ERROR",
      error: "Unable to retrieve available meal slots. Please try again later.",
    });
    consoleError.mockRestore();
  });
});

describe("GET /api/v1/reservations", () => {
  it("returns timestamps derived from the meal slot", async () => {
    poolQuery.mockResolvedValueOnce({
      rows: [{ ...reservationRow, ...slotTimes, allergens: [] }],
    } as never);

    const response = await request(app).get("/api/v1/reservations");

    expect(response.status).toBe(200);
    expect(response.body).toEqual([reservation]);
  });
});

describe("PATCH /api/v1/reservations/:id", () => {
  it("returns slot timestamps when the update returns only reservation columns", async () => {
    configureReservationUpdate();

    const response = await request(app)
      .patch(`/api/v1/reservations/${reservation.id}`)
      .send({ party_size: 4 });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      reservation: { ...reservation, party_size: 4 },
      tables: [
        {
          dining_table_id: tableId,
          table_number: 1,
          seats_assigned: 4,
        },
      ],
    });
    expect(clientQuery).toHaveBeenCalledWith("COMMIT");
    expect(release).toHaveBeenCalledTimes(1);
  });
});

describe("GET /api/v1/reservations/:id", () => {
  it("returns the reservation and its assigned tables", async () => {
    const reservationDetails = {
      ...reservation,
      tables: [{ dining_table_id: tableId, seats_assigned: 3 }],
    };
    poolQuery
      .mockResolvedValueOnce({ rows: [hikerRow] } as never)
      .mockResolvedValueOnce({
        rows: [
          {
            ...reservationRow,
            ...slotTimes,
            allergens: [],
            tables: reservationDetails.tables,
          },
        ],
      } as never);

    const response = await request(app).get(
      `/api/v1/reservations/${reservation.id}`,
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual(reservationDetails);
    expect(poolQuery).toHaveBeenCalledWith(
      expect.stringContaining("WHERE mr.id = $1"),
      [reservation.id],
    );
  });

  it("returns 404 when the reservation does not exist", async () => {
    poolQuery
      .mockResolvedValueOnce({ rows: [hikerRow] } as never)
      .mockResolvedValueOnce({ rows: [] } as never);

    const response = await request(app).get(
      `/api/v1/reservations/${reservation.id}`,
    );

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      code: "NOT_FOUND",
      error: "Reservation not found",
    });
  });
});

describe("Reservation dietary requirements", () => {
  it("saves preferences and normalized allergen groups before committing", async () => {
    configureAvailableSlotAndTables();
    const response = await request(app)
      .post("/api/v1/reservations")
      .send({
        ...validRequest,
        preferences: "One vegetarian",
        allergens: [
          { people_count: 2, allergens: ["SULPHITES", "MILK", "MILK"] },
          { people_count: 1, allergens: ["MILK", "LUPIN"] },
        ],
      });

    expect(response.status).toBe(201);
    expect(response.body.reservation).toEqual({
      ...reservation,
      preferences: "One vegetarian",
      allergens: allergenGroups,
    });
    expect(clientQuery).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO meal_reservation"),
      [hikerId, slotId, 3, "One vegetarian"],
    );
    for (const group of allergenGroups) {
      expect(clientQuery).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO meal_reservation_allergens"),
        [reservation.id, group.people_count, group.allergens],
      );
    }
    const queries = clientQuery.mock.calls.map(([sql]) => String(sql));
    const inserts = queries
      .map((sql, index) =>
        sql.includes("INSERT INTO meal_reservation_allergens") ? index : -1,
      )
      .filter((index) => index !== -1);
    expect(inserts).toHaveLength(2);
    for (const index of inserts) {
      expect(index).toBeGreaterThan(queries.indexOf("BEGIN"));
      expect(index).toBeLessThan(queries.indexOf("COMMIT"));
    }
    expect(clientQuery).not.toHaveBeenCalledWith("ROLLBACK");
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("accepts an empty group list and empty preferences on creation", async () => {
    configureAvailableSlotAndTables();
    const response = await request(app)
      .post("/api/v1/reservations")
      .send({ ...validRequest, allergens: [], preferences: "" });

    expect(response.status).toBe(201);
    expect(response.body.reservation).toEqual({
      ...reservation,
      preferences: "",
    });
    expect(clientQuery).not.toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO meal_reservation_allergens"),
      expect.anything(),
    );
    expect(clientQuery).toHaveBeenCalledWith("COMMIT");
  });

  it("rolls back creation if saving an allergen group fails", async () => {
    configureAvailableSlotAndTables();
    const originalQuery = clientQuery.getMockImplementation()!;
    clientQuery.mockImplementation(
      async (sql: string, params: unknown[] = []) => {
        if (sql.includes("INSERT INTO meal_reservation_allergens")) {
          throw Object.assign(new Error("Simulated allergen insert failure"), {
            code: "23514",
          });
        }
        return originalQuery(sql, params);
      },
    );
    const response = await request(app)
      .post("/api/v1/reservations")
      .send({ ...validRequest, allergens: allergenGroups });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("INVALID_REQUEST");
    expect(clientQuery).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO meal_reservation"),
      expect.anything(),
    );
    expect(clientQuery).toHaveBeenCalledWith("ROLLBACK");
    expect(clientQuery).not.toHaveBeenCalledWith("COMMIT");
    expect(sendReservationConfirmation).not.toHaveBeenCalled();
    expect(release).toHaveBeenCalledTimes(1);
  });

  describe.each(["POST", "PATCH"] as const)("%s input validation", (method) => {
    it.each([
      {
        label: "unknown allergen",
        fields: {
          allergens: [{ people_count: 1, allergens: ["INVALID"] }],
        },
      },
      {
        label: "empty allergen list in a group",
        fields: {
          allergens: [{ people_count: 1, allergens: [] }],
        },
      },
      {
        label: "zero people count",
        fields: {
          allergens: [{ people_count: 0, allergens: ["MILK"] }],
        },
      },
      {
        label: "fractional people count",
        fields: {
          allergens: [{ people_count: 1.5, allergens: ["MILK"] }],
        },
      },
      {
        label: "total exceeding party size",
        fields: {
          allergens: [
            { people_count: 2, allergens: ["MILK"] },
            { people_count: 2, allergens: ["PEANUTS"] },
          ],
        },
      },
      {
        label: "duplicate combinations in different orders",
        fields: {
          allergens: [
            { people_count: 1, allergens: ["MILK", "LUPIN"] },
            { people_count: 1, allergens: ["LUPIN", "MILK"] },
          ],
        },
      },
      { label: "null groups", fields: { allergens: null } },
      { label: "malformed group", fields: { allergens: [null] } },
      { label: "null preferences", fields: { preferences: null } },
      { label: "non-string preferences", fields: { preferences: 123 } },
    ])(
      "rejects $label before connecting to the database",
      async ({ fields }) => {
        const endpoint =
          method === "POST"
            ? request(app).post("/api/v1/reservations")
            : request(app).patch("/api/v1/reservations/" + reservation.id);
        const response = await endpoint.send({ ...validRequest, ...fields });

        expect(response.status).toBe(400);
        expect(response.body.code).toBe("INVALID_REQUEST");
        expect(poolQuery).not.toHaveBeenCalled();
        expect(connectSpy).not.toHaveBeenCalled();
        expect(clientQuery).not.toHaveBeenCalled();
      },
    );
  });

  it.each(["list", "detail"] as const)(
    "returns allergen groups and preferences in the reservation %s",
    async (view) => {
      if (view === "detail") {
        poolQuery.mockResolvedValueOnce({ rows: [hikerRow] } as never);
      }
      poolQuery.mockResolvedValueOnce({
        rows: [
          {
            ...reservationRow,
            ...slotTimes,
            preferences: "One vegetarian",
            allergens: allergenGroups,
            ...(view === "detail" ? { tables: [] } : {}),
          },
        ],
      } as never);
      const response = await request(app).get(
        view === "list"
          ? "/api/v1/reservations"
          : "/api/v1/reservations/" + reservation.id,
      );

      expect(response.status).toBe(200);
      const result = view === "list" ? response.body[0] : response.body;
      expect(result).toEqual({
        ...reservation,
        preferences: "One vegetarian",
        allergens: allergenGroups,
        ...(view === "detail" ? { tables: [] } : {}),
      });
    },
  );

  it("preserves existing groups and preferences when both fields are omitted", async () => {
    configureReservationUpdate({
      groups: allergenGroups,
      preferences: "Existing preference",
    });
    const response = await request(app)
      .patch("/api/v1/reservations/" + reservation.id)
      .send({ party_size: 4 });

    expect(response.status).toBe(200);
    expect(response.body.reservation).toEqual({
      ...reservation,
      party_size: 4,
      preferences: "Existing preference",
      allergens: allergenGroups,
    });
    expect(clientQuery).toHaveBeenCalledWith(
      expect.stringContaining("UPDATE meal_reservation"),
      [4, null, reservation.id, slotId],
    );
    expect(clientQuery).not.toHaveBeenCalledWith(
      expect.stringContaining("DELETE FROM meal_reservation_allergens"),
      expect.anything(),
    );
    expect(clientQuery).not.toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO meal_reservation_allergens"),
      expect.anything(),
    );
    expect(clientQuery).toHaveBeenCalledWith("COMMIT");
  });

  it("replaces groups and preferences while reducing party size", async () => {
    configureReservationUpdate({
      groups: allergenGroups,
      preferences: "Existing preference",
    });
    const response = await request(app)
      .patch("/api/v1/reservations/" + reservation.id)
      .send({
        party_size: 2,
        preferences: "Updated preference",
        allergens: [{ people_count: 1, allergens: ["SULPHITES", "MILK"] }],
      });

    expect(response.status).toBe(200);
    expect(response.body.reservation).toEqual({
      ...reservation,
      party_size: 2,
      preferences: "Updated preference",
      allergens: [{ people_count: 1, allergens: ["MILK", "SULPHITES"] }],
    });
    expect(clientQuery).toHaveBeenCalledWith(
      expect.stringContaining("DELETE FROM meal_reservation_allergens"),
      [reservation.id],
    );
    expect(clientQuery).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO meal_reservation_allergens"),
      [reservation.id, 1, ["MILK", "SULPHITES"]],
    );
    expect(clientQuery).toHaveBeenCalledWith(
      expect.stringContaining("UPDATE meal_reservation"),
      [2, "Updated preference", reservation.id, slotId],
    );
    const queries = clientQuery.mock.calls.map(([sql]) => String(sql));
    const deletion = queries.findIndex((sql) =>
      sql.includes("DELETE FROM meal_reservation_allergens"),
    );
    const insertion = queries.findIndex((sql) =>
      sql.includes("INSERT INTO meal_reservation_allergens"),
    );
    expect(deletion).toBeGreaterThan(queries.indexOf("BEGIN"));
    expect(insertion).toBeGreaterThan(deletion);
    expect(queries.indexOf("COMMIT")).toBeGreaterThan(insertion);
  });

  it("clears groups with an empty array while preserving omitted preferences", async () => {
    configureReservationUpdate({
      groups: allergenGroups,
      preferences: "Existing preference",
    });
    const response = await request(app)
      .patch("/api/v1/reservations/" + reservation.id)
      .send({ party_size: 1, allergens: [] });

    expect(response.status).toBe(200);
    expect(response.body.reservation.allergens).toEqual([]);
    expect(response.body.reservation.preferences).toBe("Existing preference");
    expect(clientQuery).toHaveBeenCalledWith(
      expect.stringContaining("DELETE FROM meal_reservation_allergens"),
      [reservation.id],
    );
    expect(clientQuery).not.toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO meal_reservation_allergens"),
      expect.anything(),
    );
    expect(clientQuery).toHaveBeenCalledWith("COMMIT");
  });

  it("clears preferences with an empty string while preserving omitted groups", async () => {
    configureReservationUpdate({
      groups: allergenGroups,
      preferences: "Existing preference",
    });
    const response = await request(app)
      .patch("/api/v1/reservations/" + reservation.id)
      .send({ party_size: 3, preferences: "" });

    expect(response.status).toBe(200);
    expect(response.body.reservation.preferences).toBe("");
    expect(response.body.reservation.allergens).toEqual(allergenGroups);
    expect(clientQuery).toHaveBeenCalledWith(
      expect.stringContaining("UPDATE meal_reservation"),
      [3, "", reservation.id, slotId],
    );
    expect(clientQuery).not.toHaveBeenCalledWith(
      expect.stringContaining("DELETE FROM meal_reservation_allergens"),
      expect.anything(),
    );
    expect(clientQuery).toHaveBeenCalledWith("COMMIT");
  });

  it("rejects a party size below the number of people in stored groups", async () => {
    configureReservationUpdate({ groups: allergenGroups });
    const response = await request(app)
      .patch("/api/v1/reservations/" + reservation.id)
      .send({ party_size: 2 });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("INVALID_REQUEST");
    expect(clientQuery).toHaveBeenCalledWith("ROLLBACK");
    expect(clientQuery).not.toHaveBeenCalledWith("COMMIT");
    expect(clientQuery).not.toHaveBeenCalledWith(
      expect.stringContaining("UPDATE meal_reservation"),
      expect.anything(),
    );
    expect(clientQuery).not.toHaveBeenCalledWith(
      expect.stringContaining("DELETE FROM meal_reservation_allergens"),
      expect.anything(),
    );
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("rolls back an update when saving replacement groups fails", async () => {
    configureReservationUpdate({
      groups: allergenGroups,
      preferences: "Existing preference",
      failAllergenInsert: true,
    });
    const response = await request(app)
      .patch("/api/v1/reservations/" + reservation.id)
      .send({
        party_size: 2,
        preferences: "Updated preference",
        allergens: [{ people_count: 1, allergens: ["PEANUTS"] }],
      });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("INVALID_REQUEST");
    expect(clientQuery).toHaveBeenCalledWith(
      expect.stringContaining("DELETE FROM meal_reservation_allergens"),
      [reservation.id],
    );
    expect(clientQuery).toHaveBeenCalledWith("ROLLBACK");
    expect(clientQuery).not.toHaveBeenCalledWith("COMMIT");
    expect(release).toHaveBeenCalledTimes(1);
  });
});

describe("Reservation ownership", () => {
  it.each(["POST", "GET", "PATCH", "CANCEL"] as const)(
    "rejects %s for another hiker before changing a reservation or sending email",
    async (method) => {
      const otherHikerId = "dddddddd-0001-0001-0001-000000000001";
      poolQuery
        .mockResolvedValueOnce({ rows: [hikerRow] } as never)
        .mockResolvedValueOnce({
          rows: [
            {
              ...reservationRow,
              ...slotTimes,
              hiker_id: otherHikerId,
              allergens: [],
              tables: [],
            },
          ],
        } as never);

      const path = "/api/v1/reservations/" + reservation.id;
      const response = await (method === "POST"
        ? request(app)
            .post("/api/v1/reservations")
            .send({ ...validRequest, hiker_id: otherHikerId })
        : method === "GET"
          ? request(app).get(path)
          : method === "PATCH"
            ? request(app).patch(path).send({ party_size: 4 })
            : request(app).post(`${path}/cancel`));

      expect(response.status).toBe(403);
      expect(response.body.code).toBe("INSUFFICIENT_PERMISSIONS");
      expect(poolQuery).toHaveBeenCalledWith(
        expect.stringContaining("WHERE firebase_uid = $1"),
        [hikerRow.firebase_uid],
      );
      expect(connectSpy).not.toHaveBeenCalled();
      expect(clientQuery).not.toHaveBeenCalled();
      expect(sendReservationConfirmation).not.toHaveBeenCalled();
    },
  );
});

describe("US6 reservation updates and hiker lookup", () => {
  const newSlotId = "aaaaaaaa-0002-0002-0002-000000000002";
  const newSlotDate = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  const newSlotRow = {
    id: newSlotId,
    date: newSlotDate,
    starts_at: "20:00:00",
    ends_at: "21:30:00",
  };
  const newTableId = "bbbbbbbb-0002-0002-0002-000000000002";

  it("GET /api/v1/reservations/hiker/:hikerId returns reservations and [] when none exist", async () => {
    poolQuery
      .mockResolvedValueOnce({ rows: [hikerRow] } as never)
      .mockResolvedValueOnce({
        rows: [{ ...reservationRow, ...slotTimes, allergens: [] }],
      } as never);

    const populated = await request(app).get(
      `/api/v1/reservations/hiker/${hikerId}`,
    );
    expect(populated.status).toBe(200);
    expect(populated.body).toEqual([reservation]);

    poolQuery
      .mockResolvedValueOnce({ rows: [hikerRow] } as never)
      .mockResolvedValueOnce({ rows: [] } as never);

    const empty = await request(app).get(
      `/api/v1/reservations/hiker/${hikerId}`,
    );
    expect(empty.status).toBe(200);
    expect(empty.body).toEqual([]);
  });

  it("rejects empty body or invalid meal_slot_id before touching the database", async () => {
    const emptyRes = await request(app)
      .patch(`/api/v1/reservations/${reservation.id}`)
      .send({});
    expect(emptyRes.status).toBe(400);
    expect(emptyRes.body.code).toBe("INVALID_REQUEST");

    const badSlotRes = await request(app)
      .patch(`/api/v1/reservations/${reservation.id}`)
      .send({ meal_slot_id: "   " });
    expect(badSlotRes.status).toBe(400);
    expect(badSlotRes.body).toEqual({
      code: "INVALID_REQUEST",
      error: "meal_slot_id is required",
    });

    expect(poolQuery).not.toHaveBeenCalled();
    expect(connectSpy).not.toHaveBeenCalled();
  });

  it("validates allergens against existing reservation.party_size when party_size is omitted", async () => {
    poolQuery
      .mockResolvedValueOnce({ rows: [hikerRow] } as never)
      .mockResolvedValueOnce({
        rows: [
          {
            ...reservationRow,
            party_size: 2,
            ...slotTimes,
            allergens: [],
            tables: [],
          },
        ],
      } as never);

    const response = await request(app)
      .patch(`/api/v1/reservations/${reservation.id}`)
      .send({
        allergens: [{ people_count: 3, allergens: ["MILK"] }],
      });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      code: "INVALID_REQUEST",
      error: "The total number of people with allergens exceeds party_size",
    });
    expect(connectSpy).not.toHaveBeenCalled();
  });

  it("starts transaction before locking reservation with FOR UPDATE OF mr and enforces 48h rule", async () => {
    const soonDate = new Date(Date.now() + 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    poolQuery
      .mockResolvedValueOnce({ rows: [hikerRow] } as never)
      .mockResolvedValueOnce({
        rows: [
          {
            ...reservationRow,
            meal_slot_date: soonDate,
            meal_slot_starts_at: "12:00:00",
            meal_slot_ends_at: "13:00:00",
            allergens: [],
            tables: [],
          },
        ],
      } as never);

    clientQuery.mockImplementation(async (sql: string) => {
      if (sql.includes("SELECT mr.*")) {
        return {
          rows: [
            {
              ...reservationRow,
              meal_slot_date: soonDate,
              meal_slot_starts_at: "12:00:00",
              meal_slot_ends_at: "13:00:00",
            },
          ],
        };
      }
      return { rows: [] };
    });

    const response = await request(app)
      .patch(`/api/v1/reservations/${reservation.id}`)
      .send({ party_size: 2 });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      code: "INVALID_REQUEST",
      error: "Cannot modify reservation less than 48 hours before the slot",
    });

    const calls = clientQuery.mock.calls.map(([sql]) => String(sql));
    expect(calls[0]).toBe("BEGIN");
    expect(calls[1]).toContain("FOR UPDATE OF mr");
    expect(calls).toContain("ROLLBACK");
  });

  it("moves reservation to a new meal_slot_id, reassigns tables, and sends update email", async () => {
    poolQuery
      .mockResolvedValueOnce({ rows: [hikerRow] } as never)
      .mockResolvedValueOnce({
        rows: [
          {
            ...reservationRow,
            ...slotTimes,
            allergens: [],
            tables: [],
          },
        ],
      } as never)
      .mockResolvedValueOnce({ rows: [hikerRow] } as never);

    clientQuery.mockImplementation(
      async (sql: string, params: unknown[] = []) => {
        if (sql.includes("SELECT mr.*")) {
          return { rows: [{ ...reservationRow, ...slotTimes }] };
        }
        if (sql.includes("FROM meal_slot WHERE id = $1")) {
          return { rows: [newSlotRow] };
        }
        if (sql.includes("WHERE hiker_id = $1 AND meal_slot_id = $2")) {
          return { rows: [] };
        }
        if (sql.includes("FROM meal_reservation_allergens")) {
          return { rows: [] };
        }
        if (sql.includes("FROM slot_table st")) {
          return {
            rows: [
              {
                dining_table_id: newTableId,
                table_number: 2,
                capacity: 6,
                booked: 0,
                free: 6,
              },
            ],
          };
        }
        if (sql.includes("UPDATE meal_reservation")) {
          return {
            rows: [
              {
                ...reservationRow,
                party_size: params[0],
                preferences: params[1] ?? null,
                meal_slot_id: params[3],
              },
            ],
          };
        }
        return { rows: [] };
      },
    );

    const response = await request(app)
      .patch(`/api/v1/reservations/${reservation.id}`)
      .send({ meal_slot_id: newSlotId });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      reservation: {
        ...reservation,
        meal_slot_id: newSlotId,
        starts_at: `${newSlotDate}T20:00:00.000Z`,
        ends_at: `${newSlotDate}T21:30:00.000Z`,
      },
      tables: [
        {
          dining_table_id: newTableId,
          table_number: 2,
          seats_assigned: 3,
        },
      ],
    });
    expect(clientQuery).toHaveBeenCalledWith(
      expect.stringContaining("DELETE FROM reservation_table"),
      [reservation.id],
    );
    expect(clientQuery).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO reservation_table"),
      [reservation.id, newTableId, 3],
    );
    expect(clientQuery).toHaveBeenCalledWith("COMMIT");
    expect(sendReservationUpdate).toHaveBeenCalledWith(
      "mario@example.com",
      expect.objectContaining({
        reservationId: reservation.id,
        date: newSlotDate,
        startsAt: "20:00",
        endsAt: "21:30",
        partySize: 3,
      }),
    );
  });

  it("rolls back when target slot does not exist or hiker already booked it", async () => {
    poolQuery
      .mockResolvedValueOnce({ rows: [hikerRow] } as never)
      .mockResolvedValueOnce({
        rows: [
          {
            ...reservationRow,
            ...slotTimes,
            allergens: [],
            tables: [],
          },
        ],
      } as never);

    clientQuery.mockImplementation(async (sql: string) => {
      if (sql.includes("SELECT mr.*")) {
        return { rows: [{ ...reservationRow, ...slotTimes }] };
      }
      if (sql.includes("FROM meal_slot WHERE id = $1")) {
        return { rows: [] };
      }
      return { rows: [] };
    });

    const notFoundRes = await request(app)
      .patch(`/api/v1/reservations/${reservation.id}`)
      .send({ meal_slot_id: newSlotId });
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.body.error).toBe("Slot not found");
    expect(clientQuery).toHaveBeenCalledWith("ROLLBACK");

    poolQuery
      .mockResolvedValueOnce({ rows: [hikerRow] } as never)
      .mockResolvedValueOnce({
        rows: [
          {
            ...reservationRow,
            ...slotTimes,
            allergens: [],
            tables: [],
          },
        ],
      } as never);

    clientQuery.mockImplementation(async (sql: string) => {
      if (sql.includes("SELECT mr.*")) {
        return { rows: [{ ...reservationRow, ...slotTimes }] };
      }
      if (sql.includes("FROM meal_slot WHERE id = $1")) {
        return { rows: [newSlotRow] };
      }
      if (sql.includes("WHERE hiker_id = $1 AND meal_slot_id = $2")) {
        return { rows: [{ id: "other-reservation-id" }] };
      }
      return { rows: [] };
    });

    const dupRes = await request(app)
      .patch(`/api/v1/reservations/${reservation.id}`)
      .send({ meal_slot_id: newSlotId });
    expect(dupRes.status).toBe(400);
    expect(dupRes.body.error).toBe(
      "You already have a confirmed reservation for this slot",
    );
    expect(clientQuery).toHaveBeenCalledWith("ROLLBACK");
  });

  it("GET /api/v1/reservations/hiker/:hikerId rejects requests for another hiker", async () => {
    const otherHikerId = "dddddddd-0001-0001-0001-000000000001";
    poolQuery.mockResolvedValueOnce({ rows: [hikerRow] } as never);

    const response = await request(app).get(
      `/api/v1/reservations/hiker/${otherHikerId}`,
    );

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("INSUFFICIENT_PERMISSIONS");
    expect(poolQuery).toHaveBeenCalledTimes(1);
  });

  it("updates only preferences without reassigning tables", async () => {
    const existingAssignedTables = [
      { dining_table_id: tableId, table_number: 1, seats_assigned: 3 },
    ];
    poolQuery
      .mockResolvedValueOnce({ rows: [hikerRow] } as never)
      .mockResolvedValueOnce({
        rows: [
          {
            ...reservationRow,
            ...slotTimes,
            allergens: [],
            tables: existingAssignedTables,
          },
        ],
      } as never)
      .mockResolvedValueOnce({ rows: [hikerRow] } as never);

    clientQuery.mockImplementation(
      async (sql: string, params: unknown[] = []) => {
        if (sql.includes("SELECT mr.*")) {
          return { rows: [{ ...reservationRow, ...slotTimes }] };
        }
        if (sql.includes("FROM meal_reservation_allergens")) {
          return { rows: [] };
        }
        if (sql.includes("FROM reservation_table rt")) {
          return { rows: existingAssignedTables };
        }
        if (sql.includes("UPDATE meal_reservation")) {
          return {
            rows: [
              {
                ...reservationRow,
                party_size: params[0],
                preferences: params[1],
                meal_slot_id: params[3],
              },
            ],
          };
        }
        return { rows: [] };
      },
    );

    const response = await request(app)
      .patch(`/api/v1/reservations/${reservation.id}`)
      .send({ preferences: "Window seat please" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      reservation: {
        ...reservation,
        preferences: "Window seat please",
      },
      tables: existingAssignedTables,
    });
    expect(clientQuery).not.toHaveBeenCalledWith(
      expect.stringContaining("DELETE FROM reservation_table"),
      expect.anything(),
    );
    expect(clientQuery).not.toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO reservation_table"),
      expect.anything(),
    );
    expect(clientQuery).toHaveBeenCalledWith("COMMIT");
    expect(sendReservationUpdate).toHaveBeenCalledTimes(1);
  });

  it("rejects changing to a slot less than 2 hours in advance and rolls back", async () => {
    const pastSlotRow = {
      id: newSlotId,
      date: new Date(Date.now() - 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10),
      starts_at: "12:00:00",
      ends_at: "13:00:00",
    };

    poolQuery
      .mockResolvedValueOnce({ rows: [hikerRow] } as never)
      .mockResolvedValueOnce({
        rows: [
          {
            ...reservationRow,
            ...slotTimes,
            allergens: [],
            tables: [],
          },
        ],
      } as never);

    clientQuery.mockImplementation(async (sql: string) => {
      if (sql.includes("SELECT mr.*")) {
        return { rows: [{ ...reservationRow, ...slotTimes }] };
      }
      if (sql.includes("FROM meal_slot WHERE id = $1")) {
        return { rows: [pastSlotRow] };
      }
      return { rows: [] };
    });

    const response = await request(app)
      .patch(`/api/v1/reservations/${reservation.id}`)
      .send({ meal_slot_id: newSlotId });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe(
      "Reservations must be made at least 2 hours in advance",
    );
    expect(clientQuery).toHaveBeenCalledWith("ROLLBACK");
    expect(sendReservationUpdate).not.toHaveBeenCalled();
  });

  it("rolls back and leaves tables untouched when target slot has not enough seats", async () => {
    poolQuery
      .mockResolvedValueOnce({ rows: [hikerRow] } as never)
      .mockResolvedValueOnce({
        rows: [
          {
            ...reservationRow,
            ...slotTimes,
            allergens: [],
            tables: [],
          },
        ],
      } as never);

    clientQuery.mockImplementation(async (sql: string) => {
      if (sql.includes("SELECT mr.*")) {
        return { rows: [{ ...reservationRow, ...slotTimes }] };
      }
      if (sql.includes("FROM meal_slot WHERE id = $1")) {
        return { rows: [newSlotRow] };
      }
      if (sql.includes("WHERE hiker_id = $1 AND meal_slot_id = $2")) {
        return { rows: [] };
      }
      if (sql.includes("FROM meal_reservation_allergens")) {
        return { rows: [] };
      }
      if (sql.includes("FROM slot_table st")) {
        return {
          rows: [
            {
              dining_table_id: newTableId,
              table_number: 2,
              capacity: 4,
              booked: 3,
              free: 1,
            },
          ],
        };
      }
      return { rows: [] };
    });

    const response = await request(app)
      .patch(`/api/v1/reservations/${reservation.id}`)
      .send({ meal_slot_id: newSlotId, party_size: 4 });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe(
      "Not enough seats available for the selected slot and party size",
    );
    expect(clientQuery).toHaveBeenCalledWith("ROLLBACK");
    expect(clientQuery).not.toHaveBeenCalledWith(
      expect.stringContaining("DELETE FROM reservation_table"),
      expect.anything(),
    );
    expect(clientQuery).not.toHaveBeenCalledWith(
      expect.stringContaining("UPDATE meal_reservation"),
      expect.anything(),
    );
    expect(sendReservationUpdate).not.toHaveBeenCalled();
  });

  it("returns 404 and rolls back if reservation is no longer CONFIRMED inside transaction", async () => {
    poolQuery
      .mockResolvedValueOnce({ rows: [hikerRow] } as never)
      .mockResolvedValueOnce({
        rows: [
          {
            ...reservationRow,
            ...slotTimes,
            allergens: [],
            tables: [],
          },
        ],
      } as never);

    clientQuery.mockResolvedValue({ rows: [] });

    const response = await request(app)
      .patch(`/api/v1/reservations/${reservation.id}`)
      .send({ party_size: 2 });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      code: "NOT_FOUND",
      error: "Reservation not found or not modifiable",
    });
    expect(clientQuery).toHaveBeenCalledWith("ROLLBACK");
  });

  it("fault tolerance: PATCH succeeds even if sendReservationUpdate throws an error", async () => {
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    configureReservationUpdate();
    poolQuery.mockResolvedValueOnce({ rows: [hikerRow] } as never);
    (sendReservationUpdate as jest.Mock).mockRejectedValueOnce(
      new Error("SMTP service unreachable"),
    );

    const response = await request(app)
      .patch(`/api/v1/reservations/${reservation.id}`)
      .send({ party_size: 4 });

    expect(response.status).toBe(200);
    expect(response.body.reservation.party_size).toBe(4);
    expect(sendReservationUpdate).toHaveBeenCalledTimes(1);
    consoleError.mockRestore();
  });
});

describe("POST /api/v1/reservations/:id/cancel", () => {
  const path = `/api/v1/reservations/${reservation.id}/cancel`;
  const startsAt = Date.parse(reservation.starts_at);
  let nowSpy: jest.SpyInstance<number, []>;

  beforeEach(() => {
    nowSpy = jest.spyOn(Date, "now").mockReturnValue(startsAt - 30 * 60 * 1000);
  });

  afterEach(() => {
    nowSpy.mockRestore();
  });

  function configureCancellation({
    status = "CONFIRMED",
    failedStatement,
    rollbackFails = false,
  }: {
    status?: string;
    failedStatement?: string;
    rollbackFails?: boolean;
  } = {}) {
    const storedReservation = { ...reservationRow, ...slotTimes, status };
    poolQuery
      .mockResolvedValueOnce({ rows: [hikerRow] } as never)
      .mockResolvedValueOnce({
        rows: [{ ...storedReservation, allergens: [], tables: [] }],
      } as never);

    clientQuery.mockImplementation(async (sql: string) => {
      if (failedStatement && sql.includes(failedStatement)) {
        throw new Error("Simulated cancellation database failure");
      }
      if (rollbackFails && sql === "ROLLBACK") {
        throw new Error("Simulated rollback failure");
      }
      if (sql.includes("SELECT mr.*")) {
        return {
          rows: status === "CONFIRMED" ? [storedReservation] : [],
        };
      }
      return { rows: [] };
    });
  }

  function expectNoCancellationWrites() {
    const mutations = clientQuery.mock.calls
      .map(([sql]) => String(sql).trim())
      .filter((sql) => /^(BEGIN|UPDATE|DELETE|COMMIT|ROLLBACK)\b/i.test(sql));
    expect(mutations).toEqual([]);
    expect(release).toHaveBeenCalledTimes(1);
  }

  it.each([
    ["three hours", 3 * 60 * 60 * 1000],
    ["thirty minutes", 30 * 60 * 1000],
    ["one millisecond", 1],
  ] as const)(
    "cancels %s before the start, preserves the reservation and releases its seats",
    async (_description, millisecondsBeforeStart) => {
      nowSpy.mockReturnValue(startsAt - millisecondsBeforeStart);
      configureCancellation();

      const response = await request(app).post(path);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        message: "Reservation cancelled successfully",
      });
      expect(clientQuery).toHaveBeenCalledWith(
        expect.stringContaining("SET status = 'CANCELLED'"),
        [reservation.id],
      );
      expect(clientQuery).toHaveBeenCalledWith(
        expect.stringContaining("DELETE FROM reservation_table"),
        [reservation.id],
      );
      expect(clientQuery).not.toHaveBeenCalledWith(
        expect.stringMatching(/DELETE\s+FROM\s+meal_reservation\b/i),
        expect.anything(),
      );

      const statements = clientQuery.mock.calls.map(([sql]) =>
        String(sql).trim(),
      );
      const updateIndex = statements.findIndex((sql) =>
        sql.startsWith("UPDATE meal_reservation"),
      );
      const releaseSeatsIndex = statements.findIndex((sql) =>
        sql.startsWith("DELETE FROM reservation_table"),
      );
      expect(statements.indexOf("BEGIN")).toBeGreaterThanOrEqual(0);
      expect(statements.indexOf("BEGIN")).toBeLessThan(updateIndex);
      expect(updateIndex).toBeLessThan(releaseSeatsIndex);
      expect(releaseSeatsIndex).toBeLessThan(statements.indexOf("COMMIT"));
      expect(clientQuery).not.toHaveBeenCalledWith("ROLLBACK");
      expect(release).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    ["exactly at the start", 0],
    ["one millisecond after the start", 1],
    ["one day after the start", 24 * 60 * 60 * 1000],
  ] as const)(
    "rejects cancellation %s without changing the reservation or its seats",
    async (_description, millisecondsAfterStart) => {
      nowSpy.mockReturnValue(startsAt + millisecondsAfterStart);
      configureCancellation();

      const response = await request(app).post(path);

      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        code: "INVALID_REQUEST",
        error:
          "Cannot cancel reservation after the start time of the reservation",
      });
      expectNoCancellationWrites();
    },
  );

  it("returns 404 for a missing reservation before starting a cancellation", async () => {
    poolQuery
      .mockResolvedValueOnce({ rows: [hikerRow] } as never)
      .mockResolvedValueOnce({ rows: [] } as never);

    const response = await request(app).post(path);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      code: "NOT_FOUND",
      error: "Reservation not found",
    });
    expect(connectSpy).not.toHaveBeenCalled();
    expect(clientQuery).not.toHaveBeenCalled();
  });

  it("returns 404 for an already cancelled reservation without releasing seats again", async () => {
    configureCancellation({ status: "CANCELLED" });

    const response = await request(app).post(path);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      code: "NOT_FOUND",
      error: "Reservation not found or already cancelled",
    });
    expect(clientQuery).toHaveBeenCalledWith(
      expect.stringContaining("mr.status = 'CONFIRMED'"),
      [reservation.id],
    );
    expectNoCancellationWrites();
  });

  it.each(["UPDATE meal_reservation", "DELETE FROM reservation_table"])(
    "rolls back and releases the connection when %s fails",
    async (failedStatement) => {
      const consoleError = jest
        .spyOn(console, "error")
        .mockImplementation(() => undefined);
      try {
        configureCancellation({ failedStatement });

        const response = await request(app).post(path);

        expect(response.status).toBe(500);
        expect(response.body).toEqual({
          code: "INTERNAL_SERVER_ERROR",
          error: "Unable to cancel the reservation.",
        });
        expect(clientQuery).toHaveBeenCalledWith("BEGIN");
        expect(clientQuery).toHaveBeenCalledWith("ROLLBACK");
        expect(clientQuery).not.toHaveBeenCalledWith("COMMIT");
        expect(release).toHaveBeenCalledTimes(1);
      } finally {
        consoleError.mockRestore();
      }
    },
  );

  it("returns 500 without attempting a transaction when acquiring a connection fails", async () => {
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    try {
      configureCancellation();
      connectSpy.mockImplementationOnce(() =>
        Promise.reject(new Error("Database connection unavailable")),
      );

      const response = await request(app).post(path);

      expect(response.status).toBe(500);
      expect(response.body.code).toBe("INTERNAL_SERVER_ERROR");
      expect(clientQuery).not.toHaveBeenCalled();
      expect(release).not.toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
    }
  });

  it("still releases the connection and reports the cancellation failure when rollback fails", async () => {
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    try {
      configureCancellation({
        failedStatement: "DELETE FROM reservation_table",
        rollbackFails: true,
      });

      const response = await request(app).post(path);

      expect(response.status).toBe(500);
      expect(response.body).toEqual({
        code: "INTERNAL_SERVER_ERROR",
        error: "Unable to cancel the reservation.",
      });
      expect(clientQuery).toHaveBeenCalledWith("ROLLBACK");
      expect(clientQuery).not.toHaveBeenCalledWith("COMMIT");
      expect(consoleError).toHaveBeenCalledWith(
        "Failed to roll back the reservation transaction:",
        expect.any(Error),
      );
      expect(release).toHaveBeenCalledTimes(1);
    } finally {
      consoleError.mockRestore();
    }
  });
});

describe("MH-07 Employee reservation time constraint & temporary hiker", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (pool.connect as jest.Mock).mockResolvedValue({
      query: clientQuery,
      release: jest.fn(),
    });
  });

  it("allows EMPLOYEE to book a slot less than 2 hours ahead and skips email for temporary hiker", async () => {
    const soon = new Date(Date.now() + 30 * 60 * 1000);
    const soonDate = soon.toISOString().slice(0, 10);
    const soonTime = `${soon.toISOString().slice(11, 16)}:00`;

    // 1. UserController/ReservationController: employee user lookup
    poolQuery
      .mockResolvedValueOnce({
        rows: [
          {
            id: "emp-1",
            firebase_uid: "test-uid",
            name: "Emp",
            email: "emp@hut.com",
            role: "EMPLOYEE",
            surname: null,
            mobile_number: null,
            notes: null,
            emergency_contact: null,
          },
        ],
      } as never)
      // 2. Temporary hiker lookup for confirmation email
      .mockResolvedValueOnce({
        rows: [
          {
            id: hikerId,
            firebase_uid: "temp-123",
            name: "WalkIn",
            surname: "",
            email: "temp-123@temporary.local",
            mobile_number: "",
            notes: null,
            emergency_contact: null,
            role: "HIKER",
          },
        ],
      } as never);

    clientQuery
      .mockResolvedValueOnce({
        rows: [
          {
            id: slotId,
            date: soonDate,
            starts_at: soonTime,
            ends_at: "23:59:00",
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] }) // dupCheck
      .mockResolvedValueOnce({ rows: [] }) // BEGIN
      .mockResolvedValueOnce({ rows: [] }) // FOR UPDATE
      .mockResolvedValueOnce({
        rows: [
          {
            dining_table_id: tableId,
            table_number: 1,
            capacity: 4,
            booked: 0,
            free: 4,
          },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            id: reservation.id,
            hiker_id: hikerId,
            meal_slot_id: slotId,
            party_size: 2,
            status: "CONFIRMED",
            preferences: null,
            created_at: new Date().toISOString(),
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] }) // insert reservation_table
      .mockResolvedValueOnce({ rows: [] }); // COMMIT

    const response = await request(app)
      .post("/api/v1/reservations")
      .send({ hiker_id: hikerId, meal_slot_id: slotId, party_size: 2 });

    expect(response.status).toBe(201);
    expect(sendReservationConfirmation).not.toHaveBeenCalled();
  });

  it("rejects EMPLOYEE booking when slot has already started", async () => {
    const past = new Date(Date.now() - 10 * 60 * 1000);
    const pastDate = past.toISOString().slice(0, 10);
    const pastTime = `${past.toISOString().slice(11, 16)}:00`;

    poolQuery.mockResolvedValueOnce({
      rows: [
        {
          id: "emp-1",
          firebase_uid: "test-uid",
          name: "Emp",
          email: "emp@hut.com",
          role: "EMPLOYEE",
          surname: null,
          mobile_number: null,
          notes: null,
          emergency_contact: null,
        },
      ],
    } as never);

    clientQuery.mockResolvedValueOnce({
      rows: [
        {
          id: slotId,
          date: pastDate,
          starts_at: pastTime,
          ends_at: "23:59:00",
        },
      ],
    });

    const response = await request(app)
      .post("/api/v1/reservations")
      .send({ hiker_id: hikerId, meal_slot_id: slotId, party_size: 2 });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe(
      "Reservations cannot be made after the beginning of the time slot",
    );
  });

  it("skips update email when updating a reservation for a temporary hiker", async () => {
    const existingAssignedTables = [
      { dining_table_id: tableId, table_number: 1, seats_assigned: 2 },
    ];
    poolQuery
      .mockResolvedValueOnce({
        rows: [
          {
            id: "emp-1",
            firebase_uid: "test-uid",
            name: "Emp",
            email: "emp@hut.com",
            role: "EMPLOYEE",
            surname: null,
            mobile_number: null,
            notes: null,
            emergency_contact: null,
          },
        ],
      } as never)
      .mockResolvedValueOnce({
        rows: [
          {
            ...reservationRow,
            ...slotTimes,
            allergens: [],
            tables: existingAssignedTables,
          },
        ],
      } as never)
      .mockResolvedValueOnce({
        rows: [
          {
            id: hikerId,
            firebase_uid: "temp-123",
            name: "WalkIn",
            surname: "",
            email: "temp-123@temporary.local",
            mobile_number: "",
            notes: null,
            emergency_contact: null,
            role: "HIKER",
          },
        ],
      } as never);

    clientQuery.mockImplementation(
      async (sql: string, params: unknown[] = []) => {
        if (sql.includes("SELECT mr.*")) {
          return { rows: [{ ...reservationRow, ...slotTimes }] };
        }
        if (sql.includes("FROM meal_reservation_allergens")) {
          return { rows: [] };
        }
        if (sql.includes("FROM reservation_table rt")) {
          return { rows: existingAssignedTables };
        }
        if (sql.includes("UPDATE meal_reservation")) {
          return {
            rows: [
              {
                ...reservationRow,
                party_size: params[0],
                preferences: params[1],
                meal_slot_id: params[3],
              },
            ],
          };
        }
        return { rows: [] };
      },
    );

    const response = await request(app)
      .patch(`/api/v1/reservations/${reservation.id}`)
      .send({ preferences: "Outdoor table" });

    expect(response.status).toBe(200);
    expect(sendReservationUpdate).not.toHaveBeenCalled();
  });
});
