import { useEffect, useRef, useState } from "react";

import { createReservation } from "../api/reservationAPI";
import { getAvailableSlots } from "../api/slotAPI";
import "../App.css";
import BookingCalendar from "../components/BookingCalendar";
import Navbar from "../components/Navbar";
import type {
  AllergenGroupDTO,
  AllergenType,
  AssignedTableDTO,
} from "../dto/ReservationDTO";
import { ALLERGEN_LABELS, AllergenType as AllergenValues } from "../dto/ReservationDTO";
import type { AvailableSlotDTO } from "../dto/SlotDTO";
import "../styles/BookTable.css";
import {
  BOOKING_NOTICE_HOURS,
  formatDay,
  formatTimeRange,
  isBookable,
} from "../utils/slotFormat";

const ALL_ALLERGENS = Object.values(AllergenValues);

interface PartyRequirement {
  id: number;
  peopleCount: string;
  hasAllergies: boolean;
  allergens: AllergenType[];
  description: string;
}

interface Booking {
  slot: AvailableSlotDTO;
  partySize: number;
  tables: AssignedTableDTO[];
  requirements: PartyRequirement[];
}

let nextRequirementId = 1;

function formatAllergens(allergens: AllergenType[]): string {
  return allergens.map((a) => ALLERGEN_LABELS[a]).join(", ");
}

function formatRequirements(requirements: PartyRequirement[]): string {
  return requirements
    .filter((r) => r.description.trim() || (r.hasAllergies && r.allergens.length > 0))
    .map((requirement) => {
      const count = Number(requirement.peopleCount);
      const parts: string[] = [];
      if (requirement.hasAllergies && requirement.allergens.length > 0) {
        parts.push(`Allergies: ${formatAllergens(requirement.allergens)}`);
      }
      if (requirement.description.trim()) {
        parts.push(requirement.description.trim());
      }
      return `${count} ${count === 1 ? "person" : "people"} — ${parts.join(" | ")}`;
    })
    .join("\n");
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

// Total seats assigned across all tables, e.g. "3 seats"
function describeSeats(tables: AssignedTableDTO[]): string {
  const seats = tables.reduce((sum, t) => sum + t.seats_assigned, 0);
  return `${seats} ${seats === 1 ? "seat" : "seats"}`;
}

function people(count: number): string {
  return `${count} ${count === 1 ? "person" : "people"}`;
}

// Backend error message (requestJSON throws ApiError with the server's text)
function serverMessage(err: unknown): string {
  return err instanceof Error
    ? err.message
    : "Sorry, your booking could not be completed. Please try again.";
}

// MH-01: the hiker picks an available slot and a party size; the backend assigns the tables
function BookTable() {
  const [slots, setSlots] = useState<AvailableSlotDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [day, setDay] = useState("");
  const [slotId, setSlotId] = useState("");
  const [partySize, setPartySize] = useState("");
  const [requirements, setRequirements] = useState<PartyRequirement[]>([]);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [confirmation, setConfirmation] = useState<{
    slot: AvailableSlotDTO;
    partySize: number;
    requirements: PartyRequirement[];
  } | null>(null);
  const confirmationDialogRef = useRef<HTMLDialogElement>(null);

  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const dialog = confirmationDialogRef.current;
    if (!dialog) return;

    if (confirmation && !dialog.open) dialog.showModal();
    if (!confirmation && dialog.open) dialog.close();
  }, [confirmation]);

  useEffect(() => {
    let active = true;

    async function loadSlots() {
      try {
        const result = await getAvailableSlots();

        if (active) {
          setSlots(result);
          setLoadError("");

          const saved = sessionStorage.getItem("tableAvailabilitySearch");
          if (!saved) return;

          // Consume the saved selection once, after the slot list has loaded.
          sessionStorage.removeItem("tableAvailabilitySearch");

          try {
            const pending = JSON.parse(saved);

            if (
              typeof pending?.meal_slot_id !== "string" ||
              !Number.isSafeInteger(pending?.party_size) ||
              pending.party_size <= 0 ||
              !Number.isFinite(pending?.expires_at) ||
              Date.now() >= pending.expires_at
            ) {
              setError("Your saved selection has expired or is invalid.");
              return;
            }

            const selectedSlot = result.find(
              (slot) => slot.meal_slot_id === pending.meal_slot_id,
            );

            if (
              !selectedSlot ||
              !isBookable(selectedSlot) ||
              selectedSlot.available_seats <= 0
            ) {
              setError("The selected meal is no longer available.");
              return;
            }

            setDay(selectedSlot.date);
            setSlotId(selectedSlot.meal_slot_id);
            setPartySize(String(pending.party_size));
          } catch {
            setError("Could not restore your saved selection.");
          }
        }
      } catch {
        if (active) {
          setLoadError(
            "Booking is not available right now. Please try again later.",
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadSlots();

    return () => {
      active = false;
    };
  }, [reloadKey]);

  // Only dates that still have a bookable slot with free seats
  const bookableSlots = slots.filter(
    (s) => isBookable(s) && s.available_seats > 0,
  );
  const days = [...new Set(bookableSlots.map((s) => s.date))];
  const daySlots = slots.filter((s) => s.date === day);
  const slot = slots.find((s) => s.meal_slot_id === slotId);

  const size = Number(partySize);
  const validSize = Number.isInteger(size) && size > 0;
  const tooMany = !!slot && validSize && size > slot.available_seats;

  function unavailableReason(s: AvailableSlotDTO): string | null {
    if (!isBookable(s)) {
      return "booking closed";
    }

    if (s.available_seats === 0) {
      return "full";
    }

    return null;
  }

  function chooseDay(value: string) {
    setDay(value);
    setSlotId("");
    setError("");
  }

  function startNewBooking() {
    setBooking(null);
    setDay("");
    setSlotId("");
    setPartySize("");
    setRequirements([]);
    setError("");
  }

  function addRequirement() {
    setRequirements((current) => [
      ...current,
      {
        id: nextRequirementId++,
        peopleCount: "1",
        hasAllergies: false,
        allergens: [],
        description: "",
      },
    ]);
  }

  function toggleRequirementAllergen(id: number, allergen: AllergenType) {
    setRequirements((current) =>
      current.map((requirement) => {
        if (requirement.id !== id) return requirement;
        const exists = requirement.allergens.includes(allergen);
        return {
          ...requirement,
          allergens: exists
            ? requirement.allergens.filter((a) => a !== allergen)
            : [...requirement.allergens, allergen],
        };
      }),
    );
    setError("");
  }

  function updateRequirement(
    id: number,
    patch: Partial<Omit<PartyRequirement, "id">>,
  ) {
    setRequirements((current) =>
      current.map((requirement) =>
        requirement.id === id ? { ...requirement, ...patch } : requirement,
      ),
    );
    setError("");
  }

  function removeRequirement(id: number) {
    setRequirements((current) =>
      current.filter((requirement) => requirement.id !== id),
    );
    setError("");
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    // Mandatory fields: date, time, number of people
    if (!day || !slot) {
      setError("Please choose a date and a time.");
      return;
    }

    if (!validSize) {
      setError("Please enter how many people are in your party.");
      return;
    }

    // Re-checked: time may have passed since the page loaded
    if (!isBookable(slot)) {
      setError(
        `Bookings close ${BOOKING_NOTICE_HOURS} hours before the meal. Please choose a later time.`,
      );
      return;
    }

    if (tooMany) {
      setError(
        `Sorry, only ${slot.available_seats} seats are free. Please reduce the number of people.`,
      );
      return;
    }

    for (const requirement of requirements) {
      const requirementCount = Number(requirement.peopleCount);
      if (!Number.isInteger(requirementCount) || requirementCount <= 0) {
        setError("Please enter a valid number of people for every requirement.");
        return;
      }
      if (requirement.hasAllergies && requirement.allergens.length === 0) {
        setError("Please select at least one allergen when allergy care is checked.");
        return;
      }
      if (!requirement.hasAllergies && !requirement.description.trim()) {
        setError("Please describe every dietary requirement.");
        return;
      }
    }

    const allergenCombos = requirements
      .filter((r) => r.hasAllergies && r.allergens.length > 0)
      .map((r) => [...r.allergens].sort((a, b) => a.localeCompare(b)).join(","));
    if (allergenCombos.some((c, i) => allergenCombos.indexOf(c) !== i)) {
      setError("Two requirements have the exact same allergens. Please combine them into one.");
      return;
    }

    const requirementsPeople = requirements.reduce(
      (sum, requirement) => sum + Number(requirement.peopleCount),
      0,
    );
    if (requirementsPeople > size) {
      setError("The people covered by dietary requirements cannot exceed your party size.");
      return;
    }

    // Set at login: the reservation belongs to the logged-in user
    const hikerId = sessionStorage.getItem("user_id");
    if (!hikerId) {
      setError(
        "Your session is missing your account details. Please log out and log in again.",
      );
      return;
    }

    setConfirmation({ slot, partySize: size, requirements });
  }

  async function confirmBooking() {
    if (!confirmation || submitting) return;

    const hikerId = sessionStorage.getItem("user_id");
    if (!hikerId) {
      setConfirmation(null);
      setError(
        "Your session is missing your account details. Please log out and log in again.",
      );
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const result = await createReservation({
        hiker_id: hikerId,
        meal_slot_id: confirmation.slot.meal_slot_id,
        party_size: confirmation.partySize,
        preferences: buildPreferencesPayload(confirmation.requirements),
        allergens: buildAllergenPayload(confirmation.requirements),
      });

      sessionStorage.removeItem("tableAvailabilitySearch");
      setBooking({ ...confirmation, tables: result.tables });
      setConfirmation(null);
    } catch (err) {
      setConfirmation(null);
      setError(serverMessage(err));
    } finally {
      setSubmitting(false);
      setReloadKey((k) => k + 1);
    }
  }

  return (
    <div className="book-table-page">
      <Navbar />
      <main className="client-booking">
        {booking ? (
          <section className="client-card client-card-confirmed" aria-live="polite">
            <h1>Your table is booked</h1>
            <p className="client-lead">
              We look forward to seeing you at the hut.
            </p>

            <dl className="client-summary">
              <div>
                <dt>Date</dt>
                <dd>{formatDay(booking.slot.date)}</dd>
              </div>
              <div>
                <dt>Time</dt>
                <dd>{formatTimeRange(booking.slot)}</dd>
              </div>
              <div>
                <dt>Party</dt>
                <dd>{people(booking.partySize)}</dd>
              </div>
              <div>
                <dt>Seats</dt>
                <dd>{describeSeats(booking.tables)}</dd>
              </div>
              {booking.requirements.length > 0 && (
                <div className="client-summary-full">
                  <dt>Requirements</dt>
                  <dd>
                    <pre className="client-requirements">
                      {formatRequirements(booking.requirements)}
                    </pre>
                  </dd>
                </div>
              )}
            </dl>

            <button
              type="button"
              className="client-button"
              onClick={startNewBooking}
            >
              Make another booking
            </button>
          </section>
        ) : (
          <form className="client-card" onSubmit={handleSubmit} noValidate>
            <h1>Book a table</h1>
            <p className="client-lead">
              Reserve a place for your party at the hut's meal service.
            </p>

            {loadError && (
              <p className="client-error" role="alert">
                {loadError}
              </p>
            )}

            {!loading && !loadError && days.length === 0 && (
              <p className="client-error" role="alert">
                There are no meals open for booking at the moment.
              </p>
            )}

            <div className="booking-grid">
              <div className="booking-calendar-col">
                <div className="client-field">
                  <span>Date</span>
                  <BookingCalendar
                    availableDays={days}
                    selected={day}
                    onSelect={chooseDay}
                  />
                  <small className="client-hint">
                    {loading
                      ? "Loading available dates…"
                      : day
                        ? formatDay(day)
                        : "Choose one of the highlighted dates."}
                  </small>
                </div>
              </div>

              <div className="booking-details-col">
                <label className="client-field">
                  <span>Time</span>
                  <select
                    value={slotId}
                    onChange={(e) => {
                      setSlotId(e.target.value);
                      setError("");
                    }}
                    disabled={!day}
                    required
                  >
                    <option value="">
                      {day ? "Choose a time" : "Choose a date first"}
                    </option>
                    {daySlots.map((s) => {
                      const reason = unavailableReason(s);

                      return (
                        <option
                          key={s.meal_slot_id}
                          value={s.meal_slot_id}
                          disabled={reason !== null}
                        >
                          {formatTimeRange(s)}
                          {reason ? ` (${reason})` : ""}
                        </option>
                      );
                    })}
                  </select>
                </label>

                <label className="client-field">
                  <span>Number of people</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={slot?.available_seats}
                    placeholder="e.g. 4"
                    value={partySize}
                    onChange={(e) => {
                      setPartySize(e.target.value);
                      setError("");
                    }}
                    required
                  />
                  {slot && (
                    <small
                      className={tooMany ? "client-hint warning" : "client-hint"}
                    >
                      {slot.available_seats} seats free at this time.
                    </small>
                  )}
                </label>

                <section className="party-requirements" aria-labelledby="party-requirements-title">
                  <div className="party-requirements-heading">
                    <div>
                      <h2 id="party-requirements-title">Party requirements</h2>
                      <p>Optional dietary needs or allergies for subsets of your party.</p>
                    </div>
                    <button
                      type="button"
                      className="requirement-add"
                      onClick={addRequirement}
                    >
                      + Add requirement
                    </button>
                  </div>

                  {requirements.map((requirement, index) => (
                    <div className="party-requirement" key={requirement.id}>
                      <div className="party-requirement-header">
                        <strong>Requirement {index + 1}</strong>
                        <button
                          type="button"
                          className="requirement-remove"
                          onClick={() => removeRequirement(requirement.id)}
                          aria-label={`Remove requirement ${index + 1}`}
                        >
                          Remove
                        </button>
                      </div>

                      <label className="requirement-count">
                        <span>People</span>
                        <input
                          type="number"
                          min={1}
                          max={validSize ? size : undefined}
                          value={requirement.peopleCount}
                          onChange={(event) =>
                            updateRequirement(requirement.id, {
                              peopleCount: event.target.value,
                            })
                          }
                        />
                      </label>

                      <label className="requirement-allergy">
                        <input
                          type="checkbox"
                          checked={requirement.hasAllergies}
                          onChange={(event) =>
                            updateRequirement(requirement.id, {
                              hasAllergies: event.target.checked,
                              allergens: event.target.checked ? requirement.allergens : [],
                            })
                          }
                        />
                        <span>Important allergy — special care needed</span>
                      </label>

                      {requirement.hasAllergies && (
                        <fieldset className="requirement-allergens-fieldset">
                          <legend>Select allergens</legend>
                          <div className="requirement-allergens-grid">
                            {ALL_ALLERGENS.map((allergen) => (
                              <label key={allergen} className="requirement-allergen-option">
                                <input
                                  type="checkbox"
                                  checked={requirement.allergens.includes(allergen)}
                                  onChange={() =>
                                    toggleRequirementAllergen(requirement.id, allergen)
                                  }
                                />
                                <span>{ALLERGEN_LABELS[allergen]}</span>
                              </label>
                            ))}
                          </div>
                        </fieldset>
                      )}

                      <label className="requirement-details">
                        <span>{requirement.hasAllergies ? "Additional notes (optional)" : "Details"}</span>
                        <textarea
                          rows={3}
                          maxLength={500}
                          placeholder={
                            requirement.hasAllergies
                              ? "e.g. severe reaction, cross-contamination note"
                              : "e.g. vegetarian, vegan, no pork"
                          }
                          value={requirement.description}
                          onChange={(event) =>
                            updateRequirement(requirement.id, {
                              description: event.target.value,
                            })
                          }
                        />
                      </label>
                    </div>
                  ))}
                </section>

                {error && (
                  <p className="client-error" role="alert">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  className="client-button"
                  disabled={submitting || loading || !!loadError || tooMany}
                >
                  {submitting ? "Booking…" : "Book table"}
                </button>

                <p className="client-note">
                  Bookings close {BOOKING_NOTICE_HOURS} hours before the meal.
                  Tables are shared with other guests; we keep your party together
                  whenever possible.
                </p>
              </div>
            </div>
          </form>
        )}
      </main>
      <dialog
        ref={confirmationDialogRef}
        className="client-confirm-dialog"
        aria-labelledby="booking-confirmation-title"
        aria-describedby="booking-confirmation-message"
        onClose={() => setConfirmation(null)}
        onCancel={(event) => {
          if (submitting) event.preventDefault();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget && !submitting) {
            setConfirmation(null);
          }
        }}
      >
        {confirmation && (
          <div className="client-confirm-content">
            <h2 id="booking-confirmation-title">Confirm your booking</h2>
            <p id="booking-confirmation-message">
              {people(confirmation.partySize)}
            </p>
            <p>
              {formatDay(confirmation.slot.date)}
            </p>
            <p>
              {formatTimeRange(confirmation.slot)}
            </p>
            {confirmation.requirements.length > 0 && (
              <div className="confirmation-requirements">
                <strong>Party requirements</strong>
                <ul>
                  {confirmation.requirements.map((requirement) => {
                    const details: string[] = [];
                    if (requirement.hasAllergies && requirement.allergens.length > 0) {
                      details.push(`Allergies: ${formatAllergens(requirement.allergens)}`);
                    }
                    if (requirement.description.trim()) {
                      details.push(requirement.description.trim());
                    }
                    return (
                      <li key={requirement.id}>
                        {people(Number(requirement.peopleCount))}: {details.join(" — ")}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
            <div className="client-confirm-actions">
              <button
                type="button"
                className="client-confirm-cancel"
                onClick={() => setConfirmation(null)}
                disabled={submitting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="client-button"
                onClick={confirmBooking}
                disabled={submitting}
              >
                {submitting ? "Booking…" : "Confirm booking"}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}

export default BookTable;
