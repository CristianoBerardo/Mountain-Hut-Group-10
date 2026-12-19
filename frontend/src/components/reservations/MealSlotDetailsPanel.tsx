import {
  Alert,
  Box,
  Button,
  NumberInput,
  Select,
  SimpleGrid,
  Stack,
  Text,
} from "@mantine/core";
import DOMPurify from "dompurify";
import { useEffect, useState, type ReactNode } from "react";
import { ApiError } from "../../api/request";
import { getSlotMenu } from "../../api/slotAPI";
import type { MenuDTO } from "../../dto/MenuDTO";
import type { AllergenType } from "../../dto/ReservationDTO";
import type { PartyRequirement } from "../../utils/dietaryRequirements";
import { formatDay } from "../../utils/slotFormat";
import BookingCalendar from "../BookingCalendar";
import DietaryRequirementsSection from "./DietaryRequirementsSection";

export interface SlotSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface MealSlotDetailsPanelProps {
  dateLabel?: string;
  availableDays: string[];
  selectedDay: string;
  loadingSlots: boolean;
  onSelectDay: (day: string) => void;
  selectedSlotId: string;
  slotOptions: SlotSelectOption[];
  onSelectSlot: (slotId: string) => void;
  partySize: string;
  maxPartySize?: number;
  partySizePlaceholder?: string;
  partySizeHint?: ReactNode;
  onChangePartySize: (value: string) => void;
  requirements: PartyRequirement[];
  requirementsTitle?: string;
  requirementsSubtitle?: string;
  requirementsAddLabel?: string;
  maxRequirementPeople?: number;
  onAddRequirement: () => void;
  onUpdateRequirement: (
    id: number,
    patch: Partial<Omit<PartyRequirement, "id">>,
  ) => void;
  onToggleAllergen: (id: number, allergen: AllergenType) => void;
  onRemoveRequirement: (id: number) => void;
  error?: string;
  submitLabel: string;
  submittingLabel?: string;
  submitting: boolean;
  submitDisabled?: boolean;
  footerNote?: ReactNode;
}

function MealSlotDetailsPanel({
  dateLabel = "Date",
  availableDays,
  selectedDay,
  loadingSlots,
  onSelectDay,
  selectedSlotId,
  slotOptions,
  onSelectSlot,
  partySize,
  maxPartySize,
  partySizePlaceholder,
  partySizeHint,
  onChangePartySize,
  requirements,
  requirementsTitle,
  requirementsSubtitle,
  requirementsAddLabel,
  maxRequirementPeople,
  onAddRequirement,
  onUpdateRequirement,
  onToggleAllergen,
  onRemoveRequirement,
  error,
  submitLabel,
  submittingLabel = "Booking…",
  submitting,
  submitDisabled = false,
  footerNote,
}: MealSlotDetailsPanelProps) {
  const [slotMenu, setSlotMenu] = useState<{
    slotId: string;
    menu?: MenuDTO;
    error?: boolean;
  } | null>(null);

  useEffect(() => {
    if (!selectedSlotId) {
      return;
    }

    let active = true;
    getSlotMenu(selectedSlotId)
      .then((menu) => {
        if (active) setSlotMenu({ slotId: selectedSlotId, menu });
      })
      .catch((error: unknown) => {
        if (active) {
          setSlotMenu({
            slotId: selectedSlotId,
            error: !(error instanceof ApiError && error.status === 404),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [selectedSlotId]);

  const currentMenu = slotMenu?.slotId === selectedSlotId ? slotMenu : null;
  const visibleMenu = selectedSlotId ? currentMenu?.menu : null;

  return (
    <SimpleGrid
      cols={{ base: 1, md: 2 }}
      spacing="xl"
      style={{ alignItems: "start" }}
    >
      <Stack gap="xs">
        <Text fw={600} size="sm" c="var(--mh-text-label)">
          {dateLabel}
        </Text>
        <BookingCalendar
          availableDays={availableDays}
          selected={selectedDay}
          onSelect={onSelectDay}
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
          placeholder={selectedDay ? "Choose a time" : "Choose a date first"}
          value={selectedSlotId || null}
          onChange={(value) => onSelectSlot(value ?? "")}
          disabled={!selectedDay}
          data={slotOptions}
        />

        {selectedSlotId && (
          <Box
            p="sm"
            style={{
              borderRadius: 10,
              backgroundColor: "#f4f1ea",
              border: visibleMenu
                ? "1px solid rgba(45, 71, 57, 0.18)"
                : "1px dashed rgba(45, 71, 57, 0.22)",
            }}
          >
            <Text fw={700} size="sm" c="#2d4739" mb={visibleMenu ? 4 : 0}>
              Menu of the Day
            </Text>
            {visibleMenu ? (
              <Box
                className="mh-menu-content"
                style={{
                  fontSize: "0.88rem",
                  lineHeight: 1.5,
                  color: "#1e2b24",
                }}
                dangerouslySetInnerHTML={{
                  __html: DOMPurify.sanitize(visibleMenu.content),
                }}
              />
            ) : (
              <Text size="xs" c="dimmed" mt={2}>
                {!currentMenu
                  ? "Loading menu..."
                  : currentMenu.error
                    ? "Unable to load the menu."
                    : "No menu has been defined for this slot."}
              </Text>
            )}
          </Box>
        )}

        <Stack gap={4}>
          <NumberInput
            label="Number of people"
            withAsterisk
            min={1}
            max={maxPartySize}
            allowDecimal={false}
            placeholder={partySizePlaceholder}
            value={partySize === "" ? "" : Number(partySize)}
            onChange={(val) => onChangePartySize(val === "" ? "" : String(val))}
          />
          {partySizeHint}
        </Stack>

        <DietaryRequirementsSection
          requirements={requirements}
          title={requirementsTitle}
          subtitle={requirementsSubtitle}
          addLabel={requirementsAddLabel}
          maxPeople={maxRequirementPeople}
          onAdd={onAddRequirement}
          onUpdate={onUpdateRequirement}
          onToggleAllergen={onToggleAllergen}
          onRemove={onRemoveRequirement}
        />

        {error && (
          <Alert color="red" variant="light" role="alert">
            {error}
          </Alert>
        )}

        <Button
          type="submit"
          size="lg"
          fullWidth
          loading={submitting}
          disabled={submitDisabled}
        >
          {submitting ? submittingLabel : submitLabel}
        </Button>

        {footerNote && (
          <Text size="xs" c="var(--mh-text-muted)">
            {footerNote}
          </Text>
        )}
      </Stack>
    </SimpleGrid>
  );
}

export default MealSlotDetailsPanel;
