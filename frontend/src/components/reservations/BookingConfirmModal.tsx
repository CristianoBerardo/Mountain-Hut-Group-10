import { Button, Group, List, Modal, Stack, Text } from "@mantine/core";
import type { AvailableSlotDTO } from "../../dto/SlotDTO";
import {
  formatAllergens,
  type PartyRequirement,
} from "../../utils/dietaryRequirements";
import { formatDay, formatTimeRange } from "../../utils/slotFormat";

interface BookingConfirmModalProps {
  opened: boolean;
  title?: string;
  hikerLabel?: string;
  slot: AvailableSlotDTO | null;
  partySize: number;
  requirements: PartyRequirement[];
  submitting: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

function peopleLabel(count: number): string {
  return `${count} ${count === 1 ? "person" : "people"}`;
}

function BookingConfirmModal({
  opened,
  title = "Confirm your booking",
  hikerLabel,
  slot,
  partySize,
  requirements,
  submitting,
  onClose,
  onConfirm,
}: BookingConfirmModalProps) {
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      closeOnClickOutside={!submitting}
      closeOnEscape={!submitting}
      withCloseButton={!submitting}
      title={title}
      centered
      styles={{
        title: {
          fontFamily: 'Georgia, "Times New Roman", serif',
          fontSize: 22,
          color: "var(--mh-text-heading)",
        },
      }}
    >
      {slot && (
        <Stack gap="sm">
          {hikerLabel && (
            <Text fw={600} c="var(--mh-text-heading)">
              {hikerLabel}
            </Text>
          )}
          <Text c="var(--mh-text-muted)">{peopleLabel(partySize)}</Text>
          <Text c="var(--mh-text-muted)">{formatDay(slot.date)}</Text>
          <Text c="var(--mh-text-muted)">{formatTimeRange(slot)}</Text>

          {requirements.length > 0 && (
            <Stack gap={6} mt={4}>
              <Text fw={700} size="sm" c="var(--mh-text-heading)">
                Party requirements
              </Text>
              <List size="sm" c="var(--mh-text-heading)" spacing={4}>
                {requirements.map((requirement) => {
                  const details: string[] = [];
                  if (
                    requirement.hasAllergies &&
                    requirement.allergens.length > 0
                  ) {
                    details.push(
                      `Allergies: ${formatAllergens(requirement.allergens)}`,
                    );
                  }
                  if (requirement.description.trim()) {
                    details.push(requirement.description.trim());
                  }
                  return (
                    <List.Item key={requirement.id}>
                      {peopleLabel(Number(requirement.peopleCount))}:{" "}
                      {details.join(" — ")}
                    </List.Item>
                  );
                })}
              </List>
            </Stack>
          )}

          <Group justify="flex-end" gap="sm" mt="sm">
            <Button
              type="button"
              variant="default"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              loading={submitting}
              onClick={onConfirm}
            >
              Confirm booking
            </Button>
          </Group>
        </Stack>
      )}
    </Modal>
  );
}

export default BookingConfirmModal;
