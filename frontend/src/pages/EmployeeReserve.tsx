import {
  Alert,
  Badge,
  Box,
  Button,
  Checkbox,
  Container,
  Divider,
  Fieldset,
  Group,
  NumberInput,
  Paper,
  PasswordInput,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
  Title,
  UnstyledButton,
} from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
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
          <Paper
            withBorder
            radius="md"
            p={{ base: "lg", sm: 36 }}
            maw={540}
            mx="auto"
            bg="var(--mh-bg-surface)"
            style={{
              borderColor: "var(--mh-border)",
              boxShadow: "var(--mh-shadow-card)",
            }}
          >
            <Stack gap="lg" ta="left">
              <div>
                <Title order={1} fz={32} c="var(--mh-text-heading)">
                  Reservation confirmed
                </Title>
                <Text c="var(--mh-text-muted)" mt={6}>
                  The reservation for{" "}
                  <Text component="span" fw={700} c="var(--mh-text-primary)">
                    {bookingResult.hiker.name} {bookingResult.hiker.surname}
                  </Text>{" "}
                  has been saved.
                </Text>
              </div>

              <Paper
                p="md"
                radius="md"
                bg="var(--mh-bg-accent)"
                style={{ border: "1px solid var(--mh-border-accent)" }}
              >
                <Stack gap="xs">
                  <Group justify="space-between" gap="md">
                    <Text c="var(--mh-text-muted)" size="sm">
                      Hiker
                    </Text>
                    <Text fw={600} c="var(--mh-text-heading)" size="sm">
                      {bookingResult.hiker.name} {bookingResult.hiker.surname}
                    </Text>
                  </Group>
                  <Group justify="space-between" gap="md">
                    <Text c="var(--mh-text-muted)" size="sm">
                      Date
                    </Text>
                    <Text fw={600} c="var(--mh-text-heading)" size="sm">
                      {formatDay(bookingResult.slot.date)}
                    </Text>
                  </Group>
                  <Group justify="space-between" gap="md">
                    <Text c="var(--mh-text-muted)" size="sm">
                      Time
                    </Text>
                    <Text fw={600} c="var(--mh-text-heading)" size="sm">
                      {formatTimeRange(bookingResult.slot)}
                    </Text>
                  </Group>
                  <Group justify="space-between" gap="md">
                    <Text c="var(--mh-text-muted)" size="sm">
                      Party
                    </Text>
                    <Text fw={600} c="var(--mh-text-heading)" size="sm">
                      {bookingResult.partySize}{" "}
                      {bookingResult.partySize === 1 ? "person" : "people"}
                    </Text>
                  </Group>
                  <Group justify="space-between" gap="md">
                    <Text c="var(--mh-text-muted)" size="sm">
                      Tables
                    </Text>
                    <Text fw={600} c="var(--mh-text-heading)" size="sm">
                      {bookingResult.tables
                        .map(
                          (t) =>
                            `Table #${t.table_number} (${t.seats_assigned})`,
                        )
                        .join(", ")}
                    </Text>
                  </Group>
                </Stack>
              </Paper>

              <Button size="lg" fullWidth onClick={startNewBooking}>
                Make another reservation
              </Button>
            </Stack>
          </Paper>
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

              {/* STEP 1: Hiker selection / creation */}
              <Stack gap="sm">
                <Text fw={600} size="sm" c="var(--mh-text-label)">
                  1. Find or create hiker
                </Text>

                <Group align="flex-end" gap="sm" wrap="nowrap">
                  <TextInput
                    placeholder="Search by name, email, or phone..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.currentTarget.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleSearch();
                      }
                    }}
                    style={{ flex: 1 }}
                  />
                  <Button
                    type="button"
                    loading={searching}
                    onClick={() => void handleSearch()}
                  >
                    Search
                  </Button>
                </Group>

                {searchError && (
                  <Alert color="gray" variant="light" py="xs">
                    {searchError}
                  </Alert>
                )}

                {searchResults.length > 0 && (
                  <Stack gap={6}>
                    {searchResults.map((hiker) => {
                      const temp = isTemporaryHiker(hiker);
                      const isSelected = selectedHiker?.id === hiker.id;
                      return (
                        <UnstyledButton
                          key={hiker.id}
                          type="button"
                          onClick={() => {
                            setSelectedHiker(hiker);
                            setGeneratedPassword("");
                          }}
                          style={{
                            width: "100%",
                            padding: "10px 12px",
                            borderRadius: "var(--mantine-radius-sm)",
                            border: isSelected
                              ? "2px solid var(--mh-brand)"
                              : "1px solid var(--mh-border-input)",
                            backgroundColor: isSelected
                              ? "var(--mh-bg-accent)"
                              : "var(--mh-bg-surface)",
                            color: "var(--mh-text-primary)",
                          }}
                        >
                          <Group justify="space-between" gap="xs" wrap="wrap">
                            <Group gap="xs">
                              <Text fw={700} size="sm">
                                {hiker.name} {hiker.surname}
                              </Text>
                              {!temp && (
                                <Text size="sm" c="var(--mh-text-muted)">
                                  {hiker.email}
                                </Text>
                              )}
                              {hiker.mobile_number && (
                                <Text size="sm" c="var(--mh-text-muted)">
                                  {hiker.mobile_number}
                                </Text>
                              )}
                            </Group>
                            {temp && (
                              <Badge variant="light" color="forest" size="sm">
                                Temporary
                              </Badge>
                            )}
                          </Group>
                        </UnstyledButton>
                      );
                    })}
                  </Stack>
                )}

                <Group gap="sm" wrap="wrap">
                  <Button
                    type="button"
                    variant="light"
                    onClick={() => {
                      setCreateMode(
                        createMode === "temporary" ? "none" : "temporary",
                      );
                      setHikerCreateError("");
                    }}
                  >
                    + Quick temporary hiker
                  </Button>
                  <Button
                    type="button"
                    variant="light"
                    onClick={() => {
                      setCreateMode(createMode === "full" ? "none" : "full");
                      setHikerCreateError("");
                    }}
                  >
                    + Create full hiker account
                  </Button>
                </Group>

                {createMode !== "none" && (
                  <Paper
                    withBorder
                    p="md"
                    radius="sm"
                    bg="var(--mh-bg-page)"
                    style={{ borderColor: "var(--mh-border)" }}
                  >
                    <Stack gap="sm">
                      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
                        <TextInput
                          label="Name"
                          withAsterisk
                          value={newName}
                          onChange={(e) => setNewName(e.currentTarget.value)}
                        />

                        {createMode === "full" && (
                          <>
                            <TextInput
                              label="Surname"
                              withAsterisk
                              value={newSurname}
                              onChange={(e) =>
                                setNewSurname(e.currentTarget.value)
                              }
                            />
                            <TextInput
                              label="Email"
                              type="email"
                              withAsterisk
                              value={newEmail}
                              onChange={(e) =>
                                setNewEmail(e.currentTarget.value)
                              }
                            />
                          </>
                        )}

                        <TextInput
                          label={
                            createMode === "full" ? "Phone" : "Phone (optional)"
                          }
                          type="tel"
                          withAsterisk={createMode === "full"}
                          value={newPhone}
                          onChange={(e) => setNewPhone(e.currentTarget.value)}
                        />

                        {createMode === "full" && (
                          <>
                            <TextInput
                              label="Notes (optional)"
                              value={newNotes}
                              onChange={(e) =>
                                setNewNotes(e.currentTarget.value)
                              }
                            />
                            <TextInput
                              label="Emergency contact (optional)"
                              value={newEmergency}
                              onChange={(e) =>
                                setNewEmergency(e.currentTarget.value)
                              }
                            />
                          </>
                        )}
                      </SimpleGrid>

                      {hikerCreateError && (
                        <Alert color="red" variant="light" role="alert">
                          {hikerCreateError}
                        </Alert>
                      )}

                      <Group gap="sm">
                        <Button
                          type="button"
                          loading={creatingHiker}
                          onClick={() => void handleCreateHiker()}
                        >
                          {createMode === "temporary"
                            ? "Save temporary hiker"
                            : "Create full account"}
                        </Button>
                        <Button
                          type="button"
                          variant="default"
                          onClick={() => setCreateMode("none")}
                        >
                          Cancel
                        </Button>
                      </Group>
                    </Stack>
                  </Paper>
                )}

                {selectedHiker && (
                  <Paper
                    withBorder
                    p="sm"
                    radius="sm"
                    bg="var(--mh-bg-accent)"
                    style={{
                      borderColor: "var(--mh-border-accent)",
                      color: "var(--mh-text-heading)",
                    }}
                  >
                    <Stack gap="xs">
                      <Text size="sm">
                        <Text component="span" fw={700}>
                          Selected hiker:
                        </Text>{" "}
                        {selectedHiker.name} {selectedHiker.surname}{" "}
                        {isTemporaryHiker(selectedHiker)
                          ? "(Temporary profile)"
                          : `(${selectedHiker.email})`}
                      </Text>
                      {generatedPassword && (
                        <Group align="center" gap="sm" wrap="wrap">
                          <Text size="sm" fw={600}>
                            Generated password:
                          </Text>
                          <PasswordInput
                            aria-label="Generated password"
                            value={generatedPassword}
                            readOnly
                            visible={visible}
                            onVisibilityChange={toggle}
                            style={{ flex: 1, minWidth: 200 }}
                          />
                        </Group>
                      )}
                    </Stack>
                  </Paper>
                )}
              </Stack>

              <Divider color="var(--mh-border)" />

              {/* STEP 2: Calendar + Slot + Party details */}
              <SimpleGrid
                cols={{ base: 1, md: 2 }}
                spacing="xl"
                style={{ alignItems: "start" }}
              >
                <Stack gap="xs">
                  <Text fw={600} size="sm" c="var(--mh-text-label)">
                    2. Date
                  </Text>
                  <BookingCalendar
                    availableDays={availableDays}
                    selected={selectedDay}
                    onSelect={(day) => {
                      setSelectedDay(day);
                      setSelectedSlotId("");
                      setBookingError("");
                    }}
                  />
                  <Text size="xs" c="var(--mh-text-muted)">
                    {loadingSlots
                      ? "Loading available dates…"
                      : selectedDay
                        ? formatDay(selectedDay)
                        : "Choose one of the highlighted dates."}
                  </Text>
                </Stack>

                <Stack gap="md">
                  <Select
                    label="Time"
                    withAsterisk
                    placeholder={
                      selectedDay ? "Choose a time" : "Choose a date first"
                    }
                    value={selectedSlotId || null}
                    onChange={(value) => {
                      setSelectedSlotId(value ?? "");
                      setBookingError("");
                    }}
                    disabled={!selectedDay}
                    data={daySlots.map((s) => ({
                      value: s.meal_slot_id,
                      label: `${formatTimeRange(s)} (${s.available_seats} seats left)`,
                    }))}
                  />

                  <NumberInput
                    label="Number of people"
                    withAsterisk
                    min={1}
                    max={selectedSlot?.available_seats}
                    allowDecimal={false}
                    value={partySize === "" ? "" : Number(partySize)}
                    onChange={(val) => {
                      setPartySize(val === "" ? "" : String(val));
                      setBookingError("");
                    }}
                  />

                  <Stack gap="sm">
                    <Group justify="space-between" align="flex-start" gap="sm">
                      <div>
                        <Title order={2} fz={17} c="var(--mh-text-heading)">
                          Dietary requirements (optional)
                        </Title>
                        <Text size="xs" c="var(--mh-text-muted)">
                          Add allergies or food preferences for guests.
                        </Text>
                      </div>
                      <Button
                        type="button"
                        variant="light"
                        size="xs"
                        onClick={addRequirement}
                      >
                        + Add group
                      </Button>
                    </Group>

                    {requirements.map((req, index) => (
                      <Paper
                        key={req.id}
                        withBorder
                        p="sm"
                        radius="md"
                        bg="var(--mh-bg-subtle)"
                        style={{ borderColor: "var(--mh-border-subtle)" }}
                      >
                        <Stack gap="xs">
                          <Group justify="space-between" align="center">
                            <Text
                              fw={700}
                              size="sm"
                              c="var(--mh-text-heading)"
                            >
                              Requirement {index + 1}
                            </Text>
                            <Button
                              type="button"
                              variant="outline"
                              color="red"
                              size="compact-xs"
                              onClick={() => removeRequirement(req.id)}
                            >
                              Remove
                            </Button>
                          </Group>

                          <NumberInput
                            label="People"
                            min={1}
                            allowDecimal={false}
                            value={
                              req.peopleCount === ""
                                ? ""
                                : Number(req.peopleCount)
                            }
                            onChange={(val) =>
                              updateRequirement(req.id, {
                                peopleCount: val === "" ? "" : String(val),
                              })
                            }
                          />

                          <Checkbox
                            label="Important allergy - special care needed"
                            checked={req.hasAllergies}
                            onChange={(e) =>
                              updateRequirement(req.id, {
                                hasAllergies: e.currentTarget.checked,
                                allergens: e.currentTarget.checked
                                  ? req.allergens
                                  : [],
                              })
                            }
                          />

                          {req.hasAllergies && (
                            <Fieldset
                              legend="Select allergens"
                              p="xs"
                              bg="var(--mh-bg-surface)"
                              style={{ borderColor: "var(--mh-border-input)" }}
                            >
                              <SimpleGrid
                                cols={{ base: 1, xs: 2 }}
                                spacing="xs"
                              >
                                {ALL_ALLERGENS.map((a) => (
                                  <Checkbox
                                    key={a}
                                    size="xs"
                                    label={ALLERGEN_LABELS[a]}
                                    checked={req.allergens.includes(a)}
                                    onChange={() => toggleAllergen(req.id, a)}
                                  />
                                ))}
                              </SimpleGrid>
                            </Fieldset>
                          )}

                          <Textarea
                            label={
                              req.hasAllergies
                                ? "Additional notes (optional)"
                                : "Details"
                            }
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
                                description: e.currentTarget.value,
                              })
                            }
                          />
                        </Stack>
                      </Paper>
                    ))}
                  </Stack>

                  {bookingError && (
                    <Alert color="red" variant="light" role="alert">
                      {bookingError}
                    </Alert>
                  )}

                  <Button type="submit" size="lg" fullWidth loading={submitting}>
                    Confirm reservation
                  </Button>
                </Stack>
              </SimpleGrid>
            </Stack>
          </Paper>
        )}
      </Container>
    </Box>
  );
}

export default EmployeeReserve;
