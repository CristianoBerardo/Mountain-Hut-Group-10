import {
  Box,
  Container,
  Divider,
  Paper,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { useEffect, useState } from "react";
import { createReservation } from "../api/reservationAPI";
import { getAvailableSlots } from "../api/slotAPI";
import type { HikerSearchResultDTO } from "../api/userAPI";
import "../App.css";
import Navbar from "../components/Navbar";
import HikerLookupPanel from "../components/reservations/HikerLookupPanel";
import MealSlotDetailsPanel from "../components/reservations/MealSlotDetailsPanel";
import ReservationConfirmationCard from "../components/reservations/ReservationConfirmationCard";
import type { AssignedTableDTO } from "../dto/ReservationDTO";
import type { AvailableSlotDTO } from "../dto/SlotDTO";
import { usePartyRequirements } from "../hooks/usePartyRequirements";
import "../styles/BookTable.css";
import {
  buildAllergenPayload,
  buildPreferencesPayload,
} from "../utils/dietaryRequirements";
import {
  formatDay,
  formatTimeRange,
  isEmployeeBookable,
} from "../utils/slotFormat";

interface BookingResult {
  hiker: HikerSearchResultDTO;
  slot: AvailableSlotDTO;
  partySize: number;
  tables: AssignedTableDTO[];
}

function serverMessage(err: unknown): string {
  return err instanceof Error
    ? err.message
    : "Something went wrong. Please try again.";
}

function EmployeeReserve() {
  const [selectedHiker, setSelectedHiker] =
    useState<HikerSearchResultDTO | null>(null);

  const [slots, setSlots] = useState<AvailableSlotDTO[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(true);
  const [selectedDay, setSelectedDay] = useState("");
  const [selectedSlotId, setSelectedSlotId] = useState("");
  const [partySize, setPartySize] = useState("2");
  const [bookingError, setBookingError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [bookingResult, setBookingResult] = useState<BookingResult | null>(
    null,
  );

  const {
    requirements,
    addRequirement,
    updateRequirement,
    toggleAllergen,
    removeRequirement,
    resetRequirements,
  } = usePartyRequirements();

  useEffect(() => {
    getAvailableSlots()
      .then(setSlots)
      .catch(() => setBookingError("Could not load meal slots."))
      .finally(() => setLoadingSlots(false));
  }, []);

  const bookableSlots = slots.filter((s) => isEmployeeBookable(s));
  const availableDays = [...new Set(bookableSlots.map((s) => s.date))].sort(
    (a, b) => a.localeCompare(b),
  );
  const daySlots = bookableSlots.filter((s) => s.date === selectedDay);
  const selectedSlot = daySlots.find((s) => s.meal_slot_id === selectedSlotId);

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
      resetRequirements();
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
        {bookingResult ? (
          <ReservationConfirmationCard
            title="Reservation confirmed"
            subtitle={
              <>
                The reservation for{" "}
                <Text component="span" fw={700} c="var(--mh-text-primary)">
                  {bookingResult.hiker.name} {bookingResult.hiker.surname}
                </Text>{" "}
                has been saved.
              </>
            }
            rows={[
              {
                label: "Hiker",
                value: `${bookingResult.hiker.name} ${bookingResult.hiker.surname}`,
              },
              {
                label: "Date",
                value: formatDay(bookingResult.slot.date),
              },
              {
                label: "Time",
                value: formatTimeRange(bookingResult.slot),
              },
              {
                label: "Party",
                value: `${bookingResult.partySize} ${bookingResult.partySize === 1 ? "person" : "people"}`,
              },
              {
                label: "Tables",
                value: bookingResult.tables
                  .map((t) => `Table #${t.table_number} (${t.seats_assigned})`)
                  .join(", "),
              },
            ]}
            actionLabel="Make another reservation"
            onAction={startNewBooking}
          />
        ) : (
          <Paper
            component="form"
            onSubmit={handleReserve}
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
                  Reserve for an hiker
                </Title>
                <Text c="var(--mh-text-muted)" mt={4}>
                  Search an existing hiker or create a temporary/full profile,
                  then book any upcoming meal slot before it starts.
                </Text>
              </div>

              <HikerLookupPanel
                selectedHiker={selectedHiker}
                onSelectHiker={setSelectedHiker}
              />

              <Divider color="var(--mh-border)" />

              <MealSlotDetailsPanel
                dateLabel="2. Date"
                availableDays={availableDays}
                selectedDay={selectedDay}
                loadingSlots={loadingSlots}
                onSelectDay={(day) => {
                  setSelectedDay(day);
                  setSelectedSlotId("");
                  setBookingError("");
                }}
                selectedSlotId={selectedSlotId}
                slotOptions={daySlots.map((s) => ({
                  value: s.meal_slot_id,
                  label: `${formatTimeRange(s)} (${s.available_seats} seats left)`,
                }))}
                onSelectSlot={(slotId) => {
                  setSelectedSlotId(slotId);
                  setBookingError("");
                }}
                partySize={partySize}
                maxPartySize={selectedSlot?.available_seats}
                onChangePartySize={(value) => {
                  setPartySize(value);
                  setBookingError("");
                }}
                requirements={requirements}
                onAddRequirement={addRequirement}
                onUpdateRequirement={updateRequirement}
                onToggleAllergen={toggleAllergen}
                onRemoveRequirement={removeRequirement}
                error={bookingError}
                submitLabel="Confirm reservation"
                submitting={submitting}
              />
            </Stack>
          </Paper>
        )}
      </Container>
    </Box>
  );
}

export default EmployeeReserve;
