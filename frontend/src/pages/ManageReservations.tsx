import { useEffect, useRef, useState, type FormEvent } from "react";

import { Trash2 } from "lucide-react";
import {
  cancelReservation,
  getReservationsByHiker,
  updateReservation,
} from "../api/reservationAPI";
import { getAvailableSlots } from "../api/slotAPI";
import Navbar from "../components/Navbar";
import {
  ALLERGEN_LABELS,
  AllergenType,
  type AllergenGroupDTO,
  type ReservationDTO,
  type UpdateReservationDTO,
} from "../dto/ReservationDTO";
import type { AvailableSlotDTO } from "../dto/SlotDTO";
import "../styles/ManageReservations.css";

const MODIFICATION_NOTICE_HOURS = 48;
const MODIFICATION_WINDOW_MS = MODIFICATION_NOTICE_HOURS * 60 * 60 * 1000;
const SLOT_BOOKING_NOTICE_MS = 2 * 60 * 60 * 1000;

function compareAlphabetically(left: string, right: string): number {
  return left.localeCompare(right, "en");
}

type ReservationEditDraft = UpdateReservationDTO & {
  meal_slot_id: string;
  party_size: number;
  allergens: AllergenGroupDTO[];
  preferences: string;
};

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

function formatSlotDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function slotStartTime(slot: AvailableSlotDTO): number {
  return Date.parse(`${slot.date}T${slot.starts_at.slice(0, 5)}:00Z`);
}

function formatSlotTime(slot: AvailableSlotDTO): string {
  return `${slot.starts_at.slice(0, 5)} – ${slot.ends_at.slice(0, 5)}`;
}

function isModifiable(reservation: ReservationDTO): boolean {
  return (
    reservation.status === "CONFIRMED" &&
    Date.parse(reservation.starts_at) - Date.now() >= MODIFICATION_WINDOW_MS
  );
}
// no constraints required, we only check that the reservation is confirmed and that the start time is in the future
function isCancellable(reservation: ReservationDTO): boolean {
  return (
    reservation.status === "CONFIRMED" &&
    Date.parse(reservation.starts_at) - Date.now() >= 0
  );
}

function hasReservationChanges(
  reservation: ReservationDTO,
  draft: ReservationEditDraft,
): boolean {
  const existingAllergens = (reservation.allergens ?? [])
    .map(
      (group) =>
        `${group.people_count}:${[...group.allergens]
          .sort(compareAlphabetically)
          .join(",")}`,
    )
    .sort(compareAlphabetically);
  const updatedAllergens = draft.allergens
    .map(
      (group) =>
        `${group.people_count}:${[...group.allergens]
          .sort(compareAlphabetically)
          .join(",")}`,
    )
    .sort(compareAlphabetically);

  return (
    draft.meal_slot_id !== reservation.meal_slot_id ||
    draft.party_size !== reservation.party_size ||
    draft.preferences !== (reservation.preferences ?? "") ||
    JSON.stringify(updatedAllergens) !== JSON.stringify(existingAllergens)
  );
}

function validateUpdate(update: ReservationEditDraft): string {
  if (!update.meal_slot_id) {
    return "Please choose a date and time for your reservation.";
  }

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
    [...group.allergens].sort(compareAlphabetically).join("|"),
  );
  if (new Set(combinations).size !== combinations.length) {
    return "Each allergen group must have a different allergen combination.";
  }

  return "";
}

function ManageReservations() {
  const hikerId = sessionStorage.getItem("user_id");
  const [reservations, setReservations] = useState<ReservationDTO[]>([]);
  const [availableSlots, setAvailableSlots] = useState<AvailableSlotDTO[]>([]);
  const [currentTime, setCurrentTime] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [slotsLoading, setSlotsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [slotLoadError, setSlotLoadError] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState("");
  const [draft, setDraft] = useState<ReservationEditDraft | null>(null);
  const [formError, setFormError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [pendingSaveReservationId, setPendingSaveReservationId] = useState<
    string | null
  >(null);
  const [pendingAllergenGroupRemoval, setPendingAllergenGroupRemoval] =
    useState<number | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelError, setCancelError] = useState("");
  const [reservationToCancel, setReservationToCancel] =
    useState<ReservationDTO | null>(null);
  const [openAllergenPicker, setOpenAllergenPicker] = useState<number | null>(
    null,
  );
  const editDialogRef = useRef<HTMLDialogElement>(null);
  const cancelDialogRef = useRef<HTMLDialogElement>(null);
  const allergenPickerRef = useRef<HTMLDialogElement>(null);
  const successDialogRef = useRef<HTMLDialogElement>(null);
  const saveConfirmationDialogRef = useRef<HTMLDialogElement>(null);
  const allergenGroupRemovalDialogRef = useRef<HTMLDialogElement>(null);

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

  useEffect(() => {
    let active = true;

    async function loadAvailableSlots() {
      try {
        const result = await getAvailableSlots();
        if (active) {
          setAvailableSlots(result);
          setSlotLoadError("");
        }
      } catch (error) {
        if (active) {
          setSlotLoadError(
            error instanceof Error
              ? error.message
              : "Available dates and times could not be loaded.",
          );
        }
      } finally {
        if (active) setSlotsLoading(false);
      }
    }

    void loadAvailableSlots();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const dialog = editDialogRef.current;
    if (!dialog) return;

    if (editingId && !dialog.open) dialog.showModal();
    if (!editingId && dialog.open) dialog.close();
  }, [editingId]);

  useEffect(() => {
    const dialog = cancelDialogRef.current;
    if (!dialog) return;

    if (reservationToCancel && !dialog.open) dialog.showModal();
    if (!reservationToCancel && dialog.open) dialog.close();
  }, [reservationToCancel]);

  useEffect(() => {
    const dialog = allergenPickerRef.current;
    if (!dialog) return;

    if (openAllergenPicker !== null && !dialog.open) dialog.showModal();
    if (openAllergenPicker === null && dialog.open) dialog.close();
  }, [openAllergenPicker]);

  useEffect(() => {
    const dialog = successDialogRef.current;
    if (!dialog) return;

    if (successMessage && !dialog.open) dialog.showModal();
    if (!successMessage && dialog.open) dialog.close();
  }, [successMessage]);

  useEffect(() => {
    const dialog = saveConfirmationDialogRef.current;
    if (!dialog) return;

    if (pendingSaveReservationId && !dialog.open) dialog.showModal();
    if (!pendingSaveReservationId && dialog.open) dialog.close();
  }, [pendingSaveReservationId]);

  useEffect(() => {
    const dialog = allergenGroupRemovalDialogRef.current;
    if (!dialog) return;

    if (pendingAllergenGroupRemoval !== null && !dialog.open) {
      dialog.showModal();
    }
    if (pendingAllergenGroupRemoval === null && dialog.open) dialog.close();
  }, [pendingAllergenGroupRemoval]);

  function startEditing(reservation: ReservationDTO) {
    setEditingId(reservation.id);
    setOpenAllergenPicker(null);
    setSelectedDate(reservation.starts_at.slice(0, 10));
    setDraft({
      meal_slot_id: reservation.meal_slot_id,
      party_size: reservation.party_size,
      allergens: (reservation.allergens ?? []).map((group) => ({
        people_count: group.people_count,
        allergens: [...group.allergens],
      })),
      preferences: reservation.preferences ?? "",
    });
    setFormError("");
    setSuccessMessage("");
  }

  function stopEditing() {
    window.scrollTo({ top: 0, behavior: "auto" });
    setEditingId(null);
    setPendingSaveReservationId(null);
    setPendingAllergenGroupRemoval(null);
    setSelectedDate("");
    setDraft(null);
    setFormError("");
    setOpenAllergenPicker(null);
  }

  function updateAllergenGroup(
    index: number,
    update: (group: AllergenGroupDTO) => AllergenGroupDTO,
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
    setOpenAllergenPicker((current) =>
      current === index
        ? null
        : current !== null && current > index
          ? current - 1
          : current,
    );
    setFormError("");
  }

  function confirmRemoveAllergenGroup() {
    if (pendingAllergenGroupRemoval === null) return;

    removeAllergenGroup(pendingAllergenGroupRemoval);
    setPendingAllergenGroupRemoval(null);
  }

  function saveChanges(
    event: FormEvent<HTMLFormElement>,
    reservationId: string,
  ) {
    event.preventDefault();
    if (!draft || saving) return;

    const reservation = reservations.find((item) => item.id === reservationId);
    if (!reservation) {
      setFormError(
        "This reservation could not be found. Please reload the page.",
      );
      return;
    }

    if (!hasReservationChanges(reservation, draft)) return;

    const validationError = validateUpdate(draft);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    const selectedSlot = availableSlots.find(
      (slot) => slot.meal_slot_id === draft.meal_slot_id,
    );
    const isChangingSlot = draft.meal_slot_id !== reservation.meal_slot_id;
    if (isChangingSlot && !selectedSlot) {
      setFormError(
        "The selected meal time is no longer available. Please choose another one.",
      );
      return;
    }

    if (isChangingSlot && selectedSlot) {
      const now = Date.now();
      if (slotStartTime(selectedSlot) - now < SLOT_BOOKING_NOTICE_MS) {
        setFormError(
          "Reservations must be changed to a meal at least 2 hours in advance. Please choose another time.",
        );
        return;
      }

      if (selectedSlot.available_seats < draft.party_size) {
        setFormError(
          `Only ${selectedSlot.available_seats} seats are available for this meal. Please choose another time or reduce the party size.`,
        );
        return;
      }
    }

    setPendingSaveReservationId(reservationId);
  }

  async function confirmSaveChanges() {
    const reservationId = pendingSaveReservationId;
    if (!reservationId || saving) return;

    if (!draft) {
      setPendingSaveReservationId(null);
      setFormError(
        "Your reservation changes are no longer available. Please try again.",
      );
      return;
    }

    setPendingSaveReservationId(null);
    setSaving(true);
    setFormError("");
    setSuccessMessage("");
    try {
      const result = await updateReservation(reservationId, draft);
      try {
        const refreshedSlots = await getAvailableSlots();
        setAvailableSlots(refreshedSlots);
        setSlotLoadError("");
      } catch (error) {
        setSlotLoadError(
          error instanceof Error
            ? error.message
            : "Available dates and times could not be refreshed.",
        );
      }
      setReservations((current) =>
        current.map((reservation) =>
          reservation.id === reservationId ? result.reservation : reservation,
        ),
      );
      setEditingId(null);
      setDraft(null);
      setOpenAllergenPicker(null);
      window.scrollTo({ top: 0, behavior: "auto" });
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
  const selectableSlots = availableSlots.filter(
    (slot) =>
      currentTime !== null &&
      slotStartTime(slot) - currentTime >= SLOT_BOOKING_NOTICE_MS,
  );
  const selectableDates = [
    ...new Set(selectableSlots.map((slot) => slot.date)),
  ];

  async function handleCancelReservation() {
    if (!reservationToCancel || cancellingId !== null) return;

    const reservationId = reservationToCancel.id;
    setCancellingId(reservationId);
    setCancelError("");
    setSuccessMessage("");

    try {
      const result = await cancelReservation(reservationId);
      // state update to reflect the cancellation without needing to reload the reservations
      setReservations((current) =>
        current.map((reservation) =>
          reservation.id === reservationId
            ? { ...reservation, status: "CANCELLED" }
            : reservation,
        ),
      );
      setSuccessMessage(
        result.message || "Reservation cancelled successfully.",
      );
      setReservationToCancel(null);
    } catch (error) {
      setCancelError(
        error instanceof Error
          ? error.message
          : "Your reservation could not be cancelled. Please try again.",
      );
    } finally {
      setCancellingId(null);
    }
  }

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
        {cancelError && !reservationToCancel && (
          <p className="client-error" role="alert">
            {cancelError}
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
            const cancellable = isCancellable(reservation);
            const isEditing = editingId === reservation.id;
            const hasChanges =
              isEditing &&
              draft !== null &&
              hasReservationChanges(reservation, draft);
            const dateSlots = selectableSlots.filter(
              (slot) => slot.date === selectedDate,
            );

            return (
              <article
                className="reservation-card"
                key={reservation.id}
                data-status={reservation.status}
              >
                <div className="reservation-card-content">
                  <div className="reservation-date-time">
                    <h2>{formatReservationDate(reservation.starts_at)}</h2>
                    <p className="reservation-time">
                      {formatReservationTime(reservation.starts_at)} –{" "}
                      {formatReservationTime(reservation.ends_at)}
                    </p>
                    <span
                      className={`reservation-status reservation-status--${reservation.status.toLowerCase()}`}
                      role="status"
                    >
                      {reservation.status}
                    </span>
                  </div>
                  <div className="reservation-card-details">
                    <div className="reservation-card-actions">
                      {!isEditing &&
                        (editable ? (
                          <button
                            type="button"
                            className="reservation-edit-button"
                            onClick={() => startEditing(reservation)}
                          >
                            Edit reservation
                          </button>
                        ) : (
                          <p className="reservations-field-hint reservation-edit-unavailable">
                            {reservation.status !== "CONFIRMED"
                              ? "This reservation can no longer be changed."
                              : `Changes close ${MODIFICATION_NOTICE_HOURS} hours before the meal.`}
                          </p>
                        ))}
                      {!isEditing && cancellable && (
                        <button
                          type="button"
                          className="reservation-cancel-button"
                          disabled={cancellingId !== null}
                          onClick={() => {
                            setCancelError("");
                            setReservationToCancel(reservation);
                          }}
                        >
                          <Trash2 size={16} aria-hidden="true" />
                          Cancel reservation
                        </button>
                      )}
                    </div>

                    <dl className="reservation-summary">
                      <div>
                        <dt>Party size</dt>
                        <dd>{reservation.party_size}</dd>
                      </div>
                      <div>
                        <dt>Allergen groups</dt>
                        <dd>
                          {(reservation.allergens ?? []).length
                            ? (reservation.allergens ?? [])
                                .map(
                                  (group) =>
                                    `${group.people_count}: ${group.allergens
                                      .map(
                                        (allergen) => ALLERGEN_LABELS[allergen],
                                      )
                                      .join(", ")}`,
                                )
                                .join("; ")
                            : "None"}
                        </dd>
                      </div>
                      <div>
                        <dt>Other requirements</dt>
                        <dd>{reservation.preferences || "None"}</dd>
                      </div>
                    </dl>
                  </div>
                </div>

                {isEditing && draft ? (
                  <dialog
                    ref={editDialogRef}
                    className="reservation-edit-dialog"
                    aria-labelledby="reservation-edit-title"
                    onClose={() => {
                      if (editingId) stopEditing();
                    }}
                    onCancel={(event) => {
                      if (saving) event.preventDefault();
                    }}
                    onClick={(event) => {
                      if (event.target === event.currentTarget && !saving) {
                        stopEditing();
                      }
                    }}
                  >
                    <div className="reservation-edit-dialog-content">
                      <header className="reservation-edit-dialog-header">
                        <h2 id="reservation-edit-title">Edit reservation</h2>
                        <p className="reservation-edit-dialog-date">
                          {formatReservationDate(reservation.starts_at)} ·{" "}
                          {formatReservationTime(reservation.starts_at)} –{" "}
                          {formatReservationTime(reservation.ends_at)}
                        </p>
                      </header>
                      <form
                        className="reservation-editor"
                        onSubmit={(event) => saveChanges(event, reservation.id)}
                      >
                        {slotLoadError ? (
                          <p className="client-error" role="alert">
                            {slotLoadError}
                          </p>
                        ) : (
                          <>
                            <div className="reservation-date-time-fields">
                              <label className="client-field">
                                <span>New date</span>
                                <select
                                  value={selectedDate}
                                  onChange={(event) => {
                                    const nextDate = event.target.value;
                                    setSelectedDate(nextDate);
                                    const slotsForDate = selectableSlots.filter(
                                      (slot) => slot.date === nextDate,
                                    );
                                    const firstAvailable = slotsForDate.find(
                                      (slot) =>
                                        slot.available_seats +
                                          (slot.meal_slot_id ===
                                          reservation.meal_slot_id
                                            ? reservation.party_size
                                            : 0) >=
                                        draft.party_size,
                                    );
                                    setDraft((current) =>
                                      current
                                        ? {
                                            ...current,
                                            meal_slot_id:
                                              firstAvailable?.meal_slot_id ??
                                              "",
                                          }
                                        : current,
                                    );
                                    setFormError("");
                                  }}
                                  disabled={
                                    slotsLoading || selectableDates.length === 0
                                  }
                                  required
                                >
                                  <option value="">Choose a date</option>
                                  {selectableDates.map((date) => (
                                    <option key={date} value={date}>
                                      {formatSlotDate(date)}
                                    </option>
                                  ))}
                                </select>
                                {slotsLoading && (
                                  <small className="reservations-field-hint">
                                    Loading available dates…
                                  </small>
                                )}
                              </label>

                              <label className="client-field">
                                <span>New time *</span>
                                <select
                                  value={draft.meal_slot_id}
                                  onChange={(event) => {
                                    setDraft({
                                      ...draft,
                                      meal_slot_id: event.target.value,
                                    });
                                    setFormError("");
                                  }}
                                  disabled={
                                    slotsLoading ||
                                    !selectedDate ||
                                    dateSlots.length === 0
                                  }
                                  required
                                >
                                  <option value="">Choose a time</option>
                                  {dateSlots.map((slot) => {
                                    const seatsAvailable =
                                      slot.available_seats +
                                      (slot.meal_slot_id ===
                                      reservation.meal_slot_id
                                        ? reservation.party_size
                                        : 0);
                                    const canFitParty =
                                      seatsAvailable >= draft.party_size;

                                    return (
                                      <option
                                        key={slot.meal_slot_id}
                                        value={slot.meal_slot_id}
                                        disabled={!canFitParty}
                                      >
                                        {formatSlotTime(slot)}
                                        {!canFitParty
                                          ? ` (${seatsAvailable} seats available)`
                                          : ""}
                                      </option>
                                    );
                                  })}
                                </select>
                                {selectedDate && dateSlots.length === 0 && (
                                  <small className="reservations-field-hint">
                                    No bookable meal times on this date.
                                  </small>
                                )}
                                <p className="reservations-field-hint reservation-availability-hint">
                                  * Available times must be at least 2 hours
                                  ahead.
                                </p>
                              </label>
                            </div>
                          </>
                        )}

                        <div className="client-field reservation-party-size-field">
                          <span>Party size </span>
                          <div className="reservation-party-size-control">
                            <button
                              type="button"
                              aria-label="Decrease party size"
                              disabled={draft.party_size <= 1}
                              onClick={() => {
                                setDraft({
                                  ...draft,
                                  party_size: Math.max(1, draft.party_size - 1),
                                });
                                setFormError("");
                              }}
                            >
                              -
                            </button>
                            <input
                              type="number"
                              aria-label="Party size"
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
                            <button
                              type="button"
                              aria-label="Increase party size"
                              onClick={() => {
                                setDraft({
                                  ...draft,
                                  party_size: draft.party_size + 1,
                                });
                                setFormError("");
                              }}
                            >
                              +
                            </button>
                          </div>
                        </div>

                        <fieldset className="reservation-allergen-groups">
                          <legend>Allergens</legend>
                          <div className="reservation-allergen-list">
                            {draft.allergens.map((group, index) => (
                              <fieldset
                                className="reservation-allergen-group"
                                key={index}
                              >
                                <span className="reservation-allergen-group-title">
                                  Group {index + 1}
                                </span>
                                <button
                                  type="button"
                                  className="reservation-remove-button"
                                  onClick={() => {
                                    if (group.allergens.length === 0) {
                                      removeAllergenGroup(index);
                                    } else {
                                      setPendingAllergenGroupRemoval(index);
                                    }
                                  }}
                                >
                                  Remove group
                                </button>
                                <div className="client-field reservation-allergen-count">
                                  <span>Number of people</span>
                                  <div className="reservation-party-size-control">
                                    <button
                                      type="button"
                                      aria-label={`Decrease people in group ${index + 1}`}
                                      disabled={group.people_count <= 1}
                                      onClick={() =>
                                        updateAllergenGroup(
                                          index,
                                          (current) => ({
                                            ...current,
                                            people_count: Math.max(
                                              1,
                                              current.people_count - 1,
                                            ),
                                          }),
                                        )
                                      }
                                    >
                                      -
                                    </button>
                                    <input
                                      type="number"
                                      aria-label={`People in group ${index + 1}`}
                                      min={1}
                                      max={draft.party_size}
                                      step={1}
                                      value={group.people_count}
                                      onChange={(event) =>
                                        updateAllergenGroup(
                                          index,
                                          (current) => ({
                                            ...current,
                                            people_count: Number(
                                              event.target.value,
                                            ),
                                          }),
                                        )
                                      }
                                      required
                                    />
                                    <button
                                      type="button"
                                      aria-label={`Increase people in group ${index + 1}`}
                                      disabled={
                                        group.people_count >= draft.party_size
                                      }
                                      onClick={() =>
                                        updateAllergenGroup(
                                          index,
                                          (current) => ({
                                            ...current,
                                            people_count: Math.min(
                                              draft.party_size,
                                              current.people_count + 1,
                                            ),
                                          }),
                                        )
                                      }
                                    >
                                      +
                                    </button>
                                  </div>
                                </div>
                                <div className="reservation-selected-allergens">
                                  {group.allergens.length > 0 ? (
                                    group.allergens.map((allergen) => (
                                      <span
                                        className="reservation-allergen-tag"
                                        key={allergen}
                                      >
                                        {ALLERGEN_LABELS[allergen]}
                                        <button
                                          type="button"
                                          aria-label={`Remove ${ALLERGEN_LABELS[allergen]}`}
                                          onClick={() =>
                                            updateAllergenGroup(
                                              index,
                                              (current) => ({
                                                ...current,
                                                allergens:
                                                  current.allergens.filter(
                                                    (item) => item !== allergen,
                                                  ),
                                              }),
                                            )
                                          }
                                        >
                                          ×
                                        </button>
                                      </span>
                                    ))
                                  ) : (
                                    <span className="reservations-field-hint">
                                      No allergens selected
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    className="reservation-add-allergen-picker-button"
                                    aria-label={
                                      openAllergenPicker === index
                                        ? "Close allergen options"
                                        : "Add allergens"
                                    }
                                    aria-expanded={openAllergenPicker === index}
                                    onClick={() =>
                                      setOpenAllergenPicker((current) =>
                                        current === index ? null : index,
                                      )
                                    }
                                  >
                                    {openAllergenPicker === index ? "×" : "+"}
                                  </button>
                                </div>
                                {openAllergenPicker === index && (
                                  <dialog
                                    ref={allergenPickerRef}
                                    className="reservation-allergen-picker"
                                    aria-labelledby="allergen-picker-title"
                                    onClose={() => setOpenAllergenPicker(null)}
                                    onCancel={(event) => {
                                      event.preventDefault();
                                      setOpenAllergenPicker(null);
                                    }}
                                    onClick={(event) => {
                                      if (
                                        event.target === event.currentTarget
                                      ) {
                                        setOpenAllergenPicker(null);
                                      }
                                    }}
                                  >
                                    <div className="reservation-allergen-picker-content">
                                      <div className="reservation-allergen-picker-header">
                                        <h3 id="allergen-picker-title">
                                          Add allergen to group {index + 1}
                                        </h3>
                                        <button
                                          type="button"
                                          aria-label="Close allergen selection"
                                          onClick={() =>
                                            setOpenAllergenPicker(null)
                                          }
                                        >
                                          ×
                                        </button>
                                      </div>
                                      <div className="reservation-allergen-picker-options">
                                        {Object.values(AllergenType)
                                          .filter(
                                            (allergen) =>
                                              !group.allergens.includes(
                                                allergen,
                                              ),
                                          )
                                          .map((allergen) => (
                                            <button
                                              type="button"
                                              key={allergen}
                                              onClick={() => {
                                                updateAllergenGroup(
                                                  index,
                                                  (current) => ({
                                                    ...current,
                                                    allergens: [
                                                      ...current.allergens,
                                                      allergen,
                                                    ],
                                                  }),
                                                );
                                                setOpenAllergenPicker(null);
                                              }}
                                            >
                                              {ALLERGEN_LABELS[allergen]}
                                            </button>
                                          ))}
                                      </div>
                                    </div>
                                  </dialog>
                                )}
                              </fieldset>
                            ))}
                          </div>
                          <button
                            type="button"
                            className="reservation-add-allergen-button"
                            onClick={addAllergenGroup}
                          >
                            + Allergen group
                          </button>
                        </fieldset>

                        <fieldset className="reservation-preferences-section">
                          <legend>Other requirements</legend>
                          <label className="reservation-preferences-field">
                            <span className="reservation-preferences-label">
                              Requirements
                            </span>
                            <textarea
                              id="reservation-preferences"
                              value={draft.preferences}
                              onChange={(event) => {
                                setDraft({
                                  ...draft,
                                  preferences: event.target.value,
                                });
                                setFormError("");
                              }}
                              rows={2}
                              placeholder="Dietary preferences or other requests"
                            />
                          </label>
                        </fieldset>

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
                          {hasChanges && (
                            <button
                              type="submit"
                              className="client-button"
                              disabled={saving}
                            >
                              {saving ? "Saving…" : "Save changes"}
                            </button>
                          )}
                        </div>
                      </form>
                    </div>
                  </dialog>
                ) : null}
              </article>
            );
          })}
        </div>
      </main>
      <dialog
        ref={cancelDialogRef}
        className="reservation-cancel-dialog"
        aria-labelledby="reservation-cancel-title"
        aria-describedby="reservation-cancel-message"
        onClose={() => setReservationToCancel(null)}
        onCancel={(event) => {
          if (cancellingId !== null) event.preventDefault();
        }}
      >
        <div className="reservation-cancel-dialog-content">
          <h2 id="reservation-cancel-title">Cancel reservation?</h2>
          <p id="reservation-cancel-message">
            Are you sure you want to cancel this reservation? This action cannot
            be undone.
          </p>
          {reservationToCancel && (
            <dl className="reservation-cancel-summary">
              <div className="reservation-cancel-summary-date">
                <dt>Date</dt>
                <dd>{formatReservationDate(reservationToCancel.starts_at)}</dd>
              </div>
              <div>
                <dt>Time</dt>
                <dd>
                  {formatReservationTime(reservationToCancel.starts_at)} -{" "}
                  {formatReservationTime(reservationToCancel.ends_at)}
                </dd>
              </div>
              <div>
                <dt>Party size</dt>
                <dd>{reservationToCancel.party_size}</dd>
              </div>
            </dl>
          )}
          {cancelError && (
            <p className="client-error" role="alert">
              {cancelError}
            </p>
          )}
          <div className="reservation-cancel-dialog-actions">
            <button
              type="button"
              className="reservation-secondary-button"
              autoFocus
              disabled={cancellingId !== null}
              onClick={() => setReservationToCancel(null)}
            >
              Keep reservation
            </button>
            <button
              type="button"
              className="reservation-cancel-button"
              disabled={cancellingId !== null || !reservationToCancel}
              onClick={handleCancelReservation}
            >
              {cancellingId !== null ? "Cancelling..." : "Cancel reservation"}
            </button>
          </div>
        </div>
      </dialog>
      <dialog
        ref={successDialogRef}
        className="reservation-success-dialog"
        aria-labelledby="reservation-success-title"
        aria-describedby="reservation-success-message"
        onClose={() => setSuccessMessage("")}
      >
        <div className="reservation-success-content" role="status">
          <div className="reservation-success-icon" aria-hidden="true">
            ✓
          </div>
          <h2 id="reservation-success-title">Success</h2>
          <p id="reservation-success-message">{successMessage}</p>
          <button
            type="button"
            className="client-button"
            onClick={() => setSuccessMessage("")}
          >
            Continue
          </button>
        </div>
      </dialog>
      <dialog
        ref={saveConfirmationDialogRef}
        className="reservation-confirmation-dialog"
        aria-labelledby="reservation-save-confirmation-title"
        aria-describedby="reservation-save-confirmation-message"
        onClose={() => setPendingSaveReservationId(null)}
      >
        <div className="reservation-confirmation-content">
          <div className="reservation-confirmation-icon" aria-hidden="true">
            ?
          </div>
          <h2 id="reservation-save-confirmation-title">
            Save reservation changes?
          </h2>
          <p id="reservation-save-confirmation-message">
            Are you sure you want to save these changes?
          </p>
          <div className="reservation-confirmation-actions">
            <button
              type="button"
              className="reservation-secondary-button"
              autoFocus
              onClick={() => setPendingSaveReservationId(null)}
            >
              Go back
            </button>
            <button
              type="button"
              className="client-button"
              onClick={confirmSaveChanges}
              disabled={saving}
            >
              {saving ? "Saving…" : "Save changes"}
            </button>
          </div>
        </div>
      </dialog>
      <dialog
        ref={allergenGroupRemovalDialogRef}
        className="reservation-confirmation-dialog"
        aria-labelledby="allergen-group-removal-title"
        aria-describedby="allergen-group-removal-message"
        onClose={() => setPendingAllergenGroupRemoval(null)}
      >
        <div className="reservation-confirmation-content">
          <div
            className="reservation-confirmation-icon reservation-confirmation-icon-danger"
            aria-hidden="true"
          >
            !
          </div>
          <h2 id="allergen-group-removal-title">Remove allergen group?</h2>
          <p id="allergen-group-removal-message">
            Are you sure you want to remove it? Its people count and selected
            allergens will be removed.
          </p>
          <div className="reservation-confirmation-actions">
            <button
              type="button"
              className="reservation-secondary-button"
              autoFocus
              onClick={() => setPendingAllergenGroupRemoval(null)}
            >
              Keep
            </button>
            <button
              type="button"
              className="reservation-remove-button"
              onClick={confirmRemoveAllergenGroup}
            >
              Remove
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}

export default ManageReservations;
