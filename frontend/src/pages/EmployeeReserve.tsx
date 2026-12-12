import { useEffect, useState } from "react";
import { createReservation } from "../api/reservationAPI";
import { getAvailableSlots } from "../api/slotAPI";
import {
  createHikerByEmployee,
  searchHikers,
  type HikerSearchResultDTO,
} from "../api/userAPI";
import "../App.css";
import BookingCalendar from "../components/BookingCalendar";
import Navbar from "../components/Navbar";
import type {
  AllergenGroupDTO,
  AllergenType,
  AssignedTableDTO,
} from "../dto/ReservationDTO";
import {
  ALLERGEN_LABELS,
  AllergenType as AllergenValues,
} from "../dto/ReservationDTO";
import type { AvailableSlotDTO } from "../dto/SlotDTO";
import "../styles/BookTable.css";
import {
  formatDay,
  formatTimeRange,
  isEmployeeBookable,
} from "../utils/slotFormat";

import { Group, PasswordInput, Stack } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";

const ALL_ALLERGENS = Object.values(AllergenValues);

interface PartyRequirement {
  id: number;
  peopleCount: string;
  hasAllergies: boolean;
  allergens: AllergenType[];
  description: string;
}

interface BookingResult {
  hiker: HikerSearchResultDTO;
  slot: AvailableSlotDTO;
  partySize: number;
  tables: AssignedTableDTO[];
}

let nextRequirementId = 1;

function isTemporaryHiker(hiker: HikerSearchResultDTO): boolean {
  return (
    hiker.firebase_uid.startsWith("temp-") ||
    hiker.email.endsWith("@temporary.local")
  );
}

function buildAllergenPayload(
  requirements: PartyRequirement[],
): AllergenGroupDTO[] | undefined {
  const groups = requirements
    .filter((r) => r.hasAllergies && r.allergens.length > 0)
    .map((r) => ({
      people_count: Number(r.peopleCount),
      allergens: r.allergens,
    }));
  return groups.length > 0 ? groups : undefined;
}

function buildPreferencesPayload(
  requirements: PartyRequirement[],
): string | undefined {
  const notes = requirements
    .filter((r) => r.description.trim())
    .map((r) => {
      const count = Number(r.peopleCount);
      return `${count} ${count === 1 ? "person" : "people"}: ${r.description.trim()}`;
    })
    .join("\n");
  return notes || undefined;
}

function serverMessage(err: unknown): string {
  return err instanceof Error
    ? err.message
    : "Something went wrong. Please try again.";
}

function EmployeeReserve() {
  // Hiker search & creation state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<HikerSearchResultDTO[]>(
    [],
  );
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [selectedHiker, setSelectedHiker] =
    useState<HikerSearchResultDTO | null>(null);

  const [createMode, setCreateMode] = useState<"none" | "temporary" | "full">(
    "none",
  );
  const [newName, setNewName] = useState("");
  const [newSurname, setNewSurname] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [newEmergency, setNewEmergency] = useState("");
  const [creatingHiker, setCreatingHiker] = useState(false);
  const [hikerCreateError, setHikerCreateError] = useState("");
  const [generatedPassword, setGeneratedPassword] = useState("");

  // Slots & reservation state
  const [slots, setSlots] = useState<AvailableSlotDTO[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(true);
  const [selectedDay, setSelectedDay] = useState("");
  const [selectedSlotId, setSelectedSlotId] = useState("");
  const [partySize, setPartySize] = useState("2");
  const [requirements, setRequirements] = useState<PartyRequirement[]>([]);
  const [bookingError, setBookingError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [bookingResult, setBookingResult] = useState<BookingResult | null>(
    null,
  );

  const [visible, { toggle }] = useDisclosure(false);

  useEffect(() => {
    getAvailableSlots()
      .then(setSlots)
      .catch(() => setBookingError("Could not load meal slots."))
      .finally(() => setLoadingSlots(false));
  }, []);

  async function handleSearch() {
    setSearchError("");
    if (!searchQuery.trim()) {
      setSearchError("Enter a name, email, or phone number to search.");
      return;
    }
    setSearching(true);
    try {
      const results = await searchHikers(searchQuery.trim());
      setSearchResults(results);
      if (results.length === 0) {
        setSearchError(
          "No hikers found. You can create a temporary or full hiker profile below.",
        );
      }
    } catch (err) {
      setSearchError(serverMessage(err));
    } finally {
      setSearching(false);
    }
  }

  async function handleCreateHiker() {
    setHikerCreateError("");
    setGeneratedPassword("");
    if (!newName.trim()) {
      setHikerCreateError("Name is required.");
      return;
    }
    if (
      createMode === "full" &&
      (!newSurname.trim() || !newEmail.trim() || !newPhone.trim())
    ) {
      setHikerCreateError(
        "Name, surname, email, and phone are required for a full account.",
      );
      return;
    }

    setCreatingHiker(true);
    try {
      const res =
        createMode === "temporary"
          ? await createHikerByEmployee({
              mode: "temporary",
              name: newName.trim(),
              mobile_number: newPhone.trim() || undefined,
            })
          : await createHikerByEmployee({
              mode: "full",
              name: newName.trim(),
              surname: newSurname.trim(),
              email: newEmail.trim(),
              mobile_number: newPhone.trim(),
              notes: newNotes.trim() || undefined,
              emergency_contact: newEmergency.trim() || undefined,
            });

      setSelectedHiker(res.hiker);
      if (res.generatedPassword) {
        setGeneratedPassword(res.generatedPassword);
      }
      setCreateMode("none");
      setNewName("");
      setNewSurname("");
      setNewEmail("");
      setNewPhone("");
      setNewNotes("");
      setNewEmergency("");
    } catch (err) {
      setHikerCreateError(serverMessage(err));
    } finally {
      setCreatingHiker(false);
    }
  }

  const bookableSlots = slots.filter((s) => isEmployeeBookable(s));
  const availableDays = [...new Set(bookableSlots.map((s) => s.date))].sort();
  const daySlots = bookableSlots.filter((s) => s.date === selectedDay);
  const selectedSlot = daySlots.find((s) => s.meal_slot_id === selectedSlotId);

  function addRequirement() {
    setRequirements((prev) => [
      ...prev,
      {
        id: nextRequirementId++,
        peopleCount: "1",
        hasAllergies: false,
        allergens: [],
        description: "",
      },
    ]);
  }

  function removeRequirement(id: number) {
    setRequirements((prev) => prev.filter((r) => r.id !== id));
  }

  function updateRequirement(id: number, patch: Partial<PartyRequirement>) {
    setRequirements((prev) =>
      prev.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    );
  }

  function toggleAllergen(id: number, allergen: AllergenType) {
    setRequirements((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const exists = r.allergens.includes(allergen);
        return {
          ...r,
          allergens: exists
            ? r.allergens.filter((a) => a !== allergen)
            : [...r.allergens, allergen],
        };
      }),
    );
  }

  async function handleReserve(e: React.FormEvent) {
    e.preventDefault();
    setBookingError("");

    if (!selectedHiker) {
      setBookingError("Please select or create a hiker first.");
      return;
    }
    if (!selectedSlot) {
      setBookingError("Please select a date and meal slot.");
      return;
    }

    const size = Number(partySize);
    if (!Number.isInteger(size) || size <= 0) {
      setBookingError("Party size must be a positive integer.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await createReservation({
        hiker_id: selectedHiker.id,
        meal_slot_id: selectedSlot.meal_slot_id,
        party_size: size,
        allergens: buildAllergenPayload(requirements),
        preferences: buildPreferencesPayload(requirements),
      });

      setBookingResult({
        hiker: selectedHiker,
        slot: selectedSlot,
        partySize: size,
        tables: response.tables,
      });
      setRequirements([]);
      const updated = await getAvailableSlots();
      setSlots(updated);
    } catch (err) {
      setBookingError(serverMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  function startNewBooking() {
    setBookingResult(null);
    setSelectedSlotId("");
    setBookingError("");
  }

  const inputStyle: React.CSSProperties = {
    background: "#fff",
    color: "#23332c",
    border: "1px solid #d9e0d6",
    borderRadius: "5px",
    padding: "10px 12px",
    fontSize: "15px",
    width: "100%",
    boxSizing: "border-box",
  };

  const secondaryBtnStyle: React.CSSProperties = {
    background: "#edf1e8",
    color: "#253c31",
    border: "1px solid #a9bea7",
    borderRadius: "5px",
    padding: "10px 16px",
    fontSize: "14px",
    fontWeight: 600,
    cursor: "pointer",
  };

  return (
    <div className="book-table-page" style={{ colorScheme: "light" }}>
      <Navbar />
      <main className="client-booking">
        {bookingResult ? (
          <section className="client-card client-card-confirmed">
            <h1>Reservation confirmed</h1>
            <p className="client-lead">
              The reservation for{" "}
              <strong>
                {bookingResult.hiker.name} {bookingResult.hiker.surname}
              </strong>{" "}
              has been saved.
            </p>

            <dl className="client-summary">
              <div>
                <dt>Hiker</dt>
                <dd>
                  {bookingResult.hiker.name} {bookingResult.hiker.surname}
                </dd>
              </div>
              <div>
                <dt>Date</dt>
                <dd>{formatDay(bookingResult.slot.date)}</dd>
              </div>
              <div>
                <dt>Time</dt>
                <dd>{formatTimeRange(bookingResult.slot)}</dd>
              </div>
              <div>
                <dt>Party</dt>
                <dd>
                  {bookingResult.partySize}{" "}
                  {bookingResult.partySize === 1 ? "person" : "people"}
                </dd>
              </div>
              <div>
                <dt>Tables</dt>
                <dd>
                  {bookingResult.tables
                    .map(
                      (t) => `Table #${t.table_number} (${t.seats_assigned})`,
                    )
                    .join(", ")}
                </dd>
              </div>
            </dl>

            <button
              type="button"
              className="client-button"
              onClick={startNewBooking}
            >
              Make another reservation
            </button>
          </section>
        ) : (
          <form className="client-card" onSubmit={handleReserve} noValidate>
            <h1>Reserve for an hiker</h1>
            <p className="client-lead">
              Search an existing hiker or create a temporary/full profile, then
              book any upcoming meal slot before it starts.
            </p>

            {/* STEP 1: Hiker selection / creation */}
            <div
              style={{
                borderBottom: "1px solid #e8e9df",
                paddingBottom: "20px",
                marginBottom: "20px",
              }}
            >
              <div className="client-field" style={{ marginBottom: "12px" }}>
                <span>1. Find or create hiker</span>
                <div style={{ display: "flex", gap: "10px" }}>
                  <input
                    type="text"
                    placeholder="Search by name, email, or phone..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleSearch();
                      }
                    }}
                    style={inputStyle}
                  />
                  <button
                    type="button"
                    className="client-button"
                    style={{ width: "auto", padding: "0 20px", margin: 0 }}
                    disabled={searching}
                    onClick={() => void handleSearch()}
                  >
                    {searching ? "Searching…" : "Search"}
                  </button>
                </div>
              </div>

              {searchError && (
                // <p className="client-error" role="warning">
                <p>{searchError}</p>
              )}

              {searchResults.length > 0 && (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "6px",
                    marginBottom: "12px",
                  }}
                >
                  {searchResults.map((hiker) => {
                    const temp = isTemporaryHiker(hiker);
                    const isSelected = selectedHiker?.id === hiker.id;
                    return (
                      <button
                        key={hiker.id}
                        type="button"
                        onClick={() => {
                          setSelectedHiker(hiker);
                          setGeneratedPassword("");
                        }}
                        style={{
                          textAlign: "left",
                          padding: "10px 12px",
                          borderRadius: "5px",
                          cursor: "pointer",
                          border: isSelected
                            ? "2px solid #315440"
                            : "1px solid #d9e0d6",
                          background: isSelected ? "#edf1e8" : "#fff",
                          color: "#23332c",
                        }}
                      >
                        <strong>
                          {hiker.name} {hiker.surname}
                        </strong>{" "}
                        {temp ? "(Temporary)" : `- ${hiker.email}`}{" "}
                        {hiker.mobile_number ? `- ${hiker.mobile_number}` : ""}
                      </button>
                    );
                  })}
                </div>
              )}

              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  style={secondaryBtnStyle}
                  onClick={() => {
                    setCreateMode(
                      createMode === "temporary" ? "none" : "temporary",
                    );
                    setHikerCreateError("");
                  }}
                >
                  + Quick temporary hiker
                </button>
                <button
                  type="button"
                  style={secondaryBtnStyle}
                  onClick={() => {
                    setCreateMode(createMode === "full" ? "none" : "full");
                    setHikerCreateError("");
                  }}
                >
                  + Create full hiker account
                </button>
              </div>

              {createMode !== "none" && (
                <div
                  style={{
                    marginTop: "14px",
                    padding: "16px",
                    background: "#f7f6f1",
                    border: "1px solid #e8e9df",
                    borderRadius: "6px",
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                    gap: "12px",
                  }}
                >
                  <label className="client-field">
                    <span>Name *</span>
                    <input
                      type="text"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      style={inputStyle}
                    />
                  </label>

                  {createMode === "full" && (
                    <>
                      <label className="client-field">
                        <span>Surname *</span>
                        <input
                          type="text"
                          value={newSurname}
                          onChange={(e) => setNewSurname(e.target.value)}
                          style={inputStyle}
                        />
                      </label>
                      <label className="client-field">
                        <span>Email *</span>
                        <input
                          type="email"
                          value={newEmail}
                          onChange={(e) => setNewEmail(e.target.value)}
                          style={inputStyle}
                        />
                      </label>
                    </>
                  )}

                  <label className="client-field">
                    <span>
                      Phone {createMode === "full" ? "*" : "(optional)"}
                    </span>
                    <input
                      type="tel"
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value)}
                      style={inputStyle}
                    />
                  </label>

                  {createMode === "full" && (
                    <>
                      <label className="client-field">
                        <span>Notes (optional)</span>
                        <input
                          type="text"
                          value={newNotes}
                          onChange={(e) => setNewNotes(e.target.value)}
                          style={inputStyle}
                        />
                      </label>
                      <label className="client-field">
                        <span>Emergency contact (optional)</span>
                        <input
                          type="text"
                          value={newEmergency}
                          onChange={(e) => setNewEmergency(e.target.value)}
                          style={inputStyle}
                        />
                      </label>
                    </>
                  )}

                  {hikerCreateError && (
                    <p
                      className="client-error"
                      role="alert"
                      style={{ gridColumn: "1 / -1", margin: 0 }}
                    >
                      {hikerCreateError}
                    </p>
                  )}

                  <div
                    style={{
                      gridColumn: "1 / -1",
                      display: "flex",
                      gap: "10px",
                      marginTop: "4px",
                    }}
                  >
                    <button
                      type="button"
                      className="client-button"
                      style={{ width: "auto", padding: "0 20px", margin: 0 }}
                      disabled={creatingHiker}
                      onClick={() => void handleCreateHiker()}
                    >
                      {creatingHiker
                        ? "Creating…"
                        : createMode === "temporary"
                          ? "Save temporary hiker"
                          : "Create full account"}
                    </button>
                    <button
                      type="button"
                      style={secondaryBtnStyle}
                      onClick={() => setCreateMode("none")}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {selectedHiker && (
                <Stack
                  gap="xs"
                  style={{
                    marginTop: "12px",
                    padding: "12px 14px",
                    background: "#edf1e8",
                    border: "1px solid #a9bea7",
                    borderRadius: "6px",
                    color: "#253c31",
                  }}
                >
                  <div>
                    <strong>Selected hiker:</strong> {selectedHiker.name}{" "}
                    {selectedHiker.surname}{" "}
                    {isTemporaryHiker(selectedHiker)
                      ? "(Temporary profile)"
                      : `(${selectedHiker.email})`}
                  </div>
                  {generatedPassword && (
                    <Group align="center" gap="sm" wrap="wrap">
                      <span style={{ fontWeight: 600 }}>
                        Generated password:
                      </span>
                      <PasswordInput
                        aria-label="Generated password"
                        value={generatedPassword}
                        readOnly
                        visible={visible}
                        onVisibilityChange={toggle}
                        style={{ flex: 1, minWidth: "200px" }}
                      />
                    </Group>
                  )}
                </Stack>
              )}
            </div>

            {/* STEP 2: Calendar + Slot + Party details */}
            <div className="booking-grid">
              <div className="booking-calendar-col">
                <div className="client-field">
                  <span>2. Date</span>
                  <BookingCalendar
                    availableDays={availableDays}
                    selected={selectedDay}
                    onSelect={(day) => {
                      setSelectedDay(day);
                      setSelectedSlotId("");
                      setBookingError("");
                    }}
                  />
                  <small className="client-hint">
                    {loadingSlots
                      ? "Loading available dates…"
                      : selectedDay
                        ? formatDay(selectedDay)
                        : "Choose one of the highlighted dates."}
                  </small>
                </div>
              </div>

              <div className="booking-details-col">
                <label className="client-field">
                  <span>Time</span>
                  <select
                    value={selectedSlotId}
                    onChange={(e) => {
                      setSelectedSlotId(e.target.value);
                      setBookingError("");
                    }}
                    disabled={!selectedDay}
                    required
                    style={inputStyle}
                  >
                    <option value="">
                      {selectedDay ? "Choose a time" : "Choose a date first"}
                    </option>
                    {daySlots.map((s) => (
                      <option key={s.meal_slot_id} value={s.meal_slot_id}>
                        {formatTimeRange(s)} ({s.available_seats} seats left)
                      </option>
                    ))}
                  </select>
                </label>

                <label className="client-field">
                  <span>Number of people</span>
                  <input
                    type="number"
                    min={1}
                    max={selectedSlot?.available_seats}
                    value={partySize}
                    onChange={(e) => {
                      setPartySize(e.target.value);
                      setBookingError("");
                    }}
                    required
                    style={inputStyle}
                  />
                </label>

                <section className="party-requirements">
                  <div className="party-requirements-heading">
                    <div>
                      <h2>Dietary requirements (optional)</h2>
                      <p>Add allergies or food preferences for guests.</p>
                    </div>
                    <button
                      type="button"
                      className="requirement-add"
                      onClick={addRequirement}
                    >
                      + Add group
                    </button>
                  </div>

                  {requirements.map((req, index) => (
                    <div key={req.id} className="party-requirement">
                      <div className="party-requirement-header">
                        <strong>Requirement {index + 1}</strong>
                        <button
                          type="button"
                          className="requirement-remove"
                          onClick={() => removeRequirement(req.id)}
                        >
                          Remove
                        </button>
                      </div>

                      <label className="requirement-count">
                        <span>People</span>
                        <input
                          type="number"
                          min={1}
                          value={req.peopleCount}
                          onChange={(e) =>
                            updateRequirement(req.id, {
                              peopleCount: e.target.value,
                            })
                          }
                        />
                      </label>

                      <label className="requirement-allergy">
                        <input
                          type="checkbox"
                          checked={req.hasAllergies}
                          onChange={(e) =>
                            updateRequirement(req.id, {
                              hasAllergies: e.target.checked,
                              allergens: e.target.checked ? req.allergens : [],
                            })
                          }
                        />
                        <span>Important allergy — special care needed</span>
                      </label>

                      {req.hasAllergies && (
                        <fieldset className="requirement-allergens-fieldset">
                          <legend>Select allergens</legend>
                          <div className="requirement-allergens-grid">
                            {ALL_ALLERGENS.map((a) => (
                              <label
                                key={a}
                                className="requirement-allergen-option"
                              >
                                <input
                                  type="checkbox"
                                  checked={req.allergens.includes(a)}
                                  onChange={() => toggleAllergen(req.id, a)}
                                />
                                <span>{ALLERGEN_LABELS[a]}</span>
                              </label>
                            ))}
                          </div>
                        </fieldset>
                      )}

                      <label className="requirement-details">
                        <span>
                          {req.hasAllergies
                            ? "Additional notes (optional)"
                            : "Details"}
                        </span>
                        <textarea
                          rows={3}
                          maxLength={500}
                          placeholder={
                            req.hasAllergies
                              ? "e.g. severe reaction, cross-contamination note"
                              : "e.g. vegetarian, vegan, no pork"
                          }
                          value={req.description}
                          onChange={(e) =>
                            updateRequirement(req.id, {
                              description: e.target.value,
                            })
                          }
                        />
                      </label>
                    </div>
                  ))}
                </section>

                {bookingError && (
                  <p className="client-error" role="alert">
                    {bookingError}
                  </p>
                )}

                <button
                  type="submit"
                  className="client-button"
                  disabled={submitting}
                >
                  {submitting ? "Booking…" : "Confirm reservation"}
                </button>
              </div>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}

export default EmployeeReserve;
