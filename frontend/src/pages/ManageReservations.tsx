import { useEffect, useState, type FormEvent } from "react";

import {
  getReservationsByHiker,
  updateReservation,
} from "../api/reservationAPI";
import Navbar from "../components/Navbar";
import {
  RESERVATION_ALLERGENS,
  type ReservationAllergen,
  type ReservationAllergenGroupDTO,
  type ReservationDTO,
  type UpdateReservationDTO,
} from "../dto/ReservationDTO";
import "../styles/ManageReservations.css";

const MODIFICATION_NOTICE_HOURS = 48;
const MODIFICATION_WINDOW_MS = MODIFICATION_NOTICE_HOURS * 60 * 60 * 1000;

function formatReservationDate(dateTime: string): string {
  return new Date(dateTime).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatReservationTime(dateTime: string): string {
  return dateTime.slice(11, 16);
}

function isModifiable(reservation: ReservationDTO): boolean {
  return (
    reservation.status === "CONFIRMED" &&
    Date.parse(reservation.starts_at) - Date.now() >= MODIFICATION_WINDOW_MS
  );
}

function allergenLabel(allergen: ReservationAllergen): string {
  return allergen
    .split("_")
    .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
    .join(" ");
}

function validateUpdate(update: UpdateReservationDTO): string {
  if (!Number.isInteger(update.party_size) || update.party_size < 1) {
    return "Party size must be a positive whole number.";
  }

  if (
    update.allergens.some(
      (group) =>
        !Number.isInteger(group.people_count) ||
        group.people_count < 1 ||
        group.allergens.length === 0,
    )
  ) {
    return "Each allergen group needs a positive number of people and at least one allergen.";
  }

  const peopleWithAllergies = update.allergens.reduce(
    (total, group) => total + group.people_count,
    0,
  );
  if (peopleWithAllergies > update.party_size) {
    return "The number of people in allergen groups cannot exceed the party size.";
  }

  const combinations = update.allergens.map((group) =>
    [...group.allergens].sort().join("|"),
  );
  if (new Set(combinations).size !== combinations.length) {
    return "Each allergen group must have a different allergen combination.";
  }

  return "";
}

function ManageReservations() {
  const hikerId = sessionStorage.getItem("user_id");
  const [reservations, setReservations] = useState<ReservationDTO[]>([]);
  const [currentTime, setCurrentTime] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<UpdateReservationDTO | null>(null);
  const [formError, setFormError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadReservations() {
      if (!hikerId) {
        setLoadError(
          "Your session is missing your account details. Please log out and log in again.",
        );
        setLoading(false);
        return;
      }

      try {
        const result = await getReservationsByHiker(hikerId);
        if (active) {
          setReservations(result);
          setCurrentTime(Date.now());
          setLoadError("");
        }
      } catch (error) {
        if (active) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "Your reservations could not be loaded. Please try again.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadReservations();
    return () => {
      active = false;
    };
  }, [hikerId]);

  function startEditing(reservation: ReservationDTO) {
    setEditingId(reservation.id);
    setDraft({
      party_size: reservation.party_size,
      allergens: reservation.allergens.map((group) => ({
        people_count: group.people_count,
        allergens: [...group.allergens],
      })),
      preferences: reservation.preferences ?? "",
    });
    setFormError("");
    setSuccessMessage("");
  }

  function stopEditing() {
    setEditingId(null);
    setDraft(null);
    setFormError("");
  }

  function updateAllergenGroup(
    index: number,
    update: (group: ReservationAllergenGroupDTO) => ReservationAllergenGroupDTO,
  ) {
    setDraft((current) =>
      current
        ? {
            ...current,
            allergens: current.allergens.map((group, groupIndex) =>
              groupIndex === index ? update(group) : group,
            ),
          }
        : current,
    );
    setFormError("");
  }

  function addAllergenGroup() {
    setDraft((current) =>
      current
        ? {
            ...current,
            allergens: [
              ...current.allergens,
              { people_count: 1, allergens: [] },
            ],
          }
        : current,
    );
    setFormError("");
  }

  function removeAllergenGroup(index: number) {
    setDraft((current) =>
      current
        ? {
            ...current,
            allergens: current.allergens.filter(
              (_, groupIndex) => groupIndex !== index,
            ),
          }
        : current,
    );
    setFormError("");
  }

  async function saveChanges(
    event: FormEvent<HTMLFormElement>,
    reservationId: string,
  ) {
    event.preventDefault();
    if (!draft || saving) return;

    const validationError = validateUpdate(draft);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    setSaving(true);
    setFormError("");
    setSuccessMessage("");
    try {
      const result = await updateReservation(reservationId, draft);
      setReservations((current) =>
        current.map((reservation) =>
          reservation.id === reservationId
            ? result.reservation
            : reservation,
        ),
      );
      setEditingId(null);
      setDraft(null);
      setSuccessMessage("Reservation updated successfully.");
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : "Your reservation could not be updated. Please try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  const visibleReservations = reservations.filter(
    (reservation) =>
      currentTime !== null && Date.parse(reservation.starts_at) > currentTime,
  );

  return (
    <div className="reservations-page">
      <Navbar />
      <main className="reservations-main">
        <header className="reservations-heading">
          <h1>My reservations</h1>
        </header>

        {loadError && (
          <p className="client-error" role="alert">
            {loadError}
          </p>
        )}
        {successMessage && (
          <p className="reservations-success" role="status">
            {successMessage}
          </p>
        )}
        {loading && <p className="reservations-empty">Loading reservations…</p>}
        {!loading && !loadError && visibleReservations.length === 0 && (
          <p className="reservations-empty">
            You do not have any upcoming reservations.
          </p>
        )}

        <div className="reservations-list">
          {visibleReservations.map((reservation) => {
            const editable = isModifiable(reservation);
            const isEditing = editingId === reservation.id;

            return (
              <article className="reservation-card" key={reservation.id}>
                <div className="reservation-card-heading">
                  <div className="reservation-date-time">
                    <h2>{formatReservationDate(reservation.starts_at)}</h2>
                    <p className="reservation-time">
                      {formatReservationTime(reservation.starts_at)} –{" "}
                      {formatReservationTime(reservation.ends_at)}
                    </p>
                  </div>
                  {!isEditing &&
                    (editable ? (
                      <button
                        type="button"
                        className="reservation-edit-button reservation-header-action"
                        onClick={() => startEditing(reservation)}
                      >
                        Edit reservation
                      </button>
                    ) : (
                      <p className="reservations-field-hint reservation-edit-unavailable reservation-header-action">
                        {reservation.status !== "CONFIRMED"
                          ? "This reservation can no longer be changed."
                          : `Changes close ${MODIFICATION_NOTICE_HOURS} hours before the meal.`}
                      </p>
                    ))}
                </div>

                <dl className="reservation-summary">
                  <div>
                    <dt>Party size</dt>
                    <dd>{reservation.party_size}</dd>
                  </div>
                  <div>
                    <dt>Allergen groups</dt>
                    <dd>
                      {reservation.allergens.length
                        ? reservation.allergens
                            .map(
                              (group) =>
                                `${group.people_count}: ${group.allergens
                                  .map(allergenLabel)
                                  .join(", ")}`,
                            )
                            .join("; ")
                        : "None"}
                    </dd>
                  </div>
                  <div className="reservation-preferences">
                    <dt>Other requirements</dt>
                    <dd>{reservation.preferences || "None"}</dd>
                  </div>
                </dl>

                {isEditing && draft ? (
                  <form
                    className="reservation-editor"
                    onSubmit={(event) => saveChanges(event, reservation.id)}
                  >
                    <label className="client-field">
                      <span>Party size</span>
                      <input
                        type="number"
                        min={1}
                        step={1}
                        value={draft.party_size}
                        onChange={(event) => {
                          setDraft({
                            ...draft,
                            party_size: Number(event.target.value),
                          });
                          setFormError("");
                        }}
                        required
                      />
                    </label>

                    <fieldset className="reservation-allergen-groups">
                      <legend>Allergens</legend>
                      <p className="reservations-field-hint">
                        Group people who share the same allergens. The total
                        number of people in these groups must not exceed the
                        party size.
                      </p>
                      {draft.allergens.map((group, index) => (
                        <fieldset
                          className="reservation-allergen-group"
                          key={index}
                        >
                          <legend>Group {index + 1}</legend>
                          <label className="client-field">
                            <span>Number of people</span>
                            <input
                              type="number"
                              min={1}
                              max={draft.party_size}
                              step={1}
                              value={group.people_count}
                              onChange={(event) =>
                                updateAllergenGroup(index, (current) => ({
                                  ...current,
                                  people_count: Number(event.target.value),
                                }))
                              }
                              required
                            />
                          </label>
                          <div className="reservation-allergen-options">
                            {RESERVATION_ALLERGENS.map((allergen) => (
                              <label key={allergen}>
                                <input
                                  type="checkbox"
                                  checked={group.allergens.includes(allergen)}
                                  onChange={(event) =>
                                    updateAllergenGroup(index, (current) => ({
                                      ...current,
                                      allergens: event.target.checked
                                        ? [...current.allergens, allergen]
                                        : current.allergens.filter(
                                            (item) => item !== allergen,
                                          ),
                                    }))
                                  }
                                />
                                {allergenLabel(allergen)}
                              </label>
                            ))}
                          </div>
                          <button
                            type="button"
                            className="reservation-text-button"
                            onClick={() => removeAllergenGroup(index)}
                          >
                            Remove group
                          </button>
                        </fieldset>
                      ))}
                      <button
                        type="button"
                        className="reservation-text-button"
                        onClick={addAllergenGroup}
                      >
                        Add allergen group
                      </button>
                    </fieldset>

                    <label className="client-field">
                      <span>Other requirements</span>
                      <textarea
                        value={draft.preferences}
                        onChange={(event) => {
                          setDraft({
                            ...draft,
                            preferences: event.target.value,
                          });
                          setFormError("");
                        }}
                        rows={3}
                        placeholder="Dietary preferences or other requests"
                      />
                    </label>

                    {formError && (
                      <p className="client-error" role="alert">
                        {formError}
                      </p>
                    )}

                    <div className="reservation-form-actions">
                      <button
                        type="button"
                        className="reservation-secondary-button"
                        onClick={stopEditing}
                        disabled={saving}
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="client-button"
                        disabled={saving}
                      >
                        {saving ? "Saving…" : "Save changes"}
                      </button>
                    </div>
                  </form>
                ) : null}
              </article>
            );
          })}
        </div>
      </main>
    </div>
  );
}

export default ManageReservations;
