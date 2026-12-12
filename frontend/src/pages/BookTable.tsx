import {
  Alert,
  Box,
  Container,
  Paper,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { useEffect, useState } from "react";
import { createReservation } from "../api/reservationAPI";
import { getAvailableSlots } from "../api/slotAPI";
import "../App.css";
import Navbar from "../components/Navbar";
import BookingConfirmModal from "../components/reservations/BookingConfirmModal";
import MealSlotDetailsPanel from "../components/reservations/MealSlotDetailsPanel";
import ReservationConfirmationCard from "../components/reservations/ReservationConfirmationCard";
import type { AssignedTableDTO } from "../dto/ReservationDTO";
import type { AvailableSlotDTO } from "../dto/SlotDTO";
import { usePartyRequirements } from "../hooks/usePartyRequirements";
import "../styles/BookTable.css";
import {
  buildAllergenPayload,
  buildPreferencesPayload,
  formatRequirements,
  type PartyRequirement,
} from "../utils/dietaryRequirements";
import {
  BOOKING_NOTICE_HOURS,
  formatDay,
  formatTimeRange,
  isBookable,
} from "../utils/slotFormat";

interface Booking {
  slot: AvailableSlotDTO;
  partySize: number;
  tables: AssignedTableDTO[];
  requirements: PartyRequirement[];
}

function describeSeats(tables: AssignedTableDTO[]): string {
  const seats = tables.reduce((sum, t) => sum + t.seats_assigned, 0);
  return `${seats} ${seats === 1 ? "seat" : "seats"}`;
}

function people(count: number): string {
  return `${count} ${count === 1 ? "person" : "people"}`;
}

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
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [confirmation, setConfirmation] = useState<{
    slot: AvailableSlotDTO;
    partySize: number;
    requirements: PartyRequirement[];
  } | null>(null);

  const [reloadKey, setReloadKey] = useState(0);

  const {
    requirements,
    addRequirement,
    updateRequirement,
    toggleAllergen,
    removeRequirement,
    resetRequirements,
  } = usePartyRequirements(() => setError(""));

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

  function startNewBooking() {
    setBooking(null);
    setDay("");
    setSlotId("");
    setPartySize("");
    resetRequirements();
    setError("");
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!day || !slot) {
      setError("Please choose a date and a time.");
      return;
    }

    if (!validSize) {
      setError("Please enter how many people are in your party.");
      return;
    }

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
        setError(
          "Please enter a valid number of people for every requirement.",
        );
        return;
      }
      if (requirement.hasAllergies && requirement.allergens.length === 0) {
        setError(
          "Please select at least one allergen when allergy care is checked.",
        );
        return;
      }
      if (!requirement.hasAllergies && !requirement.description.trim()) {
        setError("Please describe every dietary requirement.");
        return;
      }
    }

    const allergenCombos = requirements
      .filter((r) => r.hasAllergies && r.allergens.length > 0)
      .map((r) =>
        [...r.allergens].sort((a, b) => a.localeCompare(b)).join(","),
      );
    if (allergenCombos.some((c, i) => allergenCombos.indexOf(c) !== i)) {
      setError(
        "Two requirements have the exact same allergens. Please combine them into one.",
      );
      return;
    }

    const requirementsPeople = requirements.reduce(
      (sum, requirement) => sum + Number(requirement.peopleCount),
      0,
    );
    if (requirementsPeople > size) {
      setError(
        "The people covered by dietary requirements cannot exceed your party size.",
      );
      return;
    }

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
    <Box
      className="book-table-page"
      style={{
        colorScheme: "light",
        minHeight: "100vh",
        backgroundColor: "var(--mh-bg-page)",
        color: "var(--mh-text-primary)",
      }}
    >
      <Navbar />
      <Container size="md" py={56} px={20}>
        {booking ? (
          <ReservationConfirmationCard
            title="Your table is booked"
            subtitle="We look forward to seeing you at the hut."
            rows={[
              { label: "Date", value: formatDay(booking.slot.date) },
              { label: "Time", value: formatTimeRange(booking.slot) },
              { label: "Party", value: people(booking.partySize) },
              { label: "Seats", value: describeSeats(booking.tables) },
              ...(booking.requirements.length > 0
                ? [
                    {
                      label: "Requirements",
                      fullWidth: true,
                      value: (
                        <Text
                          component="pre"
                          m={0}
                          fz="sm"
                          style={{
                            fontFamily: "inherit",
                            whiteSpace: "pre-wrap",
                            wordBreak: "break-word",
                          }}
                        >
                          {formatRequirements(booking.requirements)}
                        </Text>
                      ),
                    },
                  ]
                : []),
            ]}
            actionLabel="Make another booking"
            onAction={startNewBooking}
          />
        ) : (
          <Paper
            component="form"
            onSubmit={handleSubmit}
            noValidate
            withBorder
            radius="md"
            p={{ base: "lg", sm: 40 }}
            bg="var(--mh-bg-surface)"
            style={{
              borderColor: "var(--mh-border)",
              boxShadow: "var(--mh-shadow-card)",
              textAlign: "left",
            }}
          >
            <Stack gap="lg">
              <div>
                <Title order={1} fz={32} c="var(--mh-text-heading)">
                  Book a table
                </Title>
                <Text c="var(--mh-text-muted)" mt={4}>
                  Reserve a place for your party at the hut's meal service.
                </Text>
              </div>

              {loadError && (
                <Alert color="red" variant="light" role="alert">
                  {loadError}
                </Alert>
              )}

              {!loading && !loadError && days.length === 0 && (
                <Alert color="red" variant="light" role="alert">
                  There are no meals open for booking at the moment.
                </Alert>
              )}

              <MealSlotDetailsPanel
                dateLabel="Date"
                availableDays={days}
                selectedDay={day}
                loadingSlots={loading}
                onSelectDay={(value) => {
                  setDay(value);
                  setSlotId("");
                  setError("");
                }}
                selectedSlotId={slotId}
                slotOptions={daySlots.map((s) => {
                  const reason = unavailableReason(s);
                  return {
                    value: s.meal_slot_id,
                    label: `${formatTimeRange(s)}${reason ? ` (${reason})` : ""}`,
                    disabled: reason !== null,
                  };
                })}
                onSelectSlot={(value) => {
                  setSlotId(value);
                  setError("");
                }}
                partySize={partySize}
                maxPartySize={slot?.available_seats}
                partySizePlaceholder="e.g. 4"
                partySizeHint={
                  slot ? (
                    <Text
                      size="xs"
                      fw={tooMany ? 600 : 400}
                      c={tooMany ? "red" : "var(--mh-text-muted)"}
                    >
                      {slot.available_seats} seats free at this time.
                    </Text>
                  ) : undefined
                }
                onChangePartySize={(value) => {
                  setPartySize(value);
                  setError("");
                }}
                requirements={requirements}
                requirementsTitle="Party requirements"
                requirementsSubtitle="Optional dietary needs or allergies for subsets of your party."
                requirementsAddLabel="+ Add requirement"
                maxRequirementPeople={validSize ? size : undefined}
                onAddRequirement={addRequirement}
                onUpdateRequirement={updateRequirement}
                onToggleAllergen={toggleAllergen}
                onRemoveRequirement={removeRequirement}
                error={error}
                submitLabel="Book table"
                submitting={submitting}
                submitDisabled={submitting || loading || !!loadError || tooMany}
                footerNote={`Bookings close ${BOOKING_NOTICE_HOURS} hours before the meal. Tables are shared with other guests; we keep your party together whenever possible.`}
              />
            </Stack>
          </Paper>
        )}
      </Container>

      <BookingConfirmModal
        opened={confirmation !== null}
        slot={confirmation?.slot ?? null}
        partySize={confirmation?.partySize ?? 0}
        requirements={confirmation?.requirements ?? []}
        submitting={submitting}
        onClose={() => setConfirmation(null)}
        onConfirm={() => void confirmBooking()}
      />
    </Box>
  );
}

export default BookTable;
