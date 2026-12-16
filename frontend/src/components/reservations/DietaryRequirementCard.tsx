import {
  Button,
  Checkbox,
  Fieldset,
  Group,
  NumberInput,
  Paper,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
} from "@mantine/core";
import type { AllergenType } from "../../dto/ReservationDTO";
import { ALLERGEN_LABELS } from "../../dto/ReservationDTO";
import {
  ALL_ALLERGENS,
  type PartyRequirement,
} from "../../utils/dietaryRequirements";

interface DietaryRequirementCardProps {
  requirement: PartyRequirement;
  index: number;
  maxPeople?: number;
  onUpdate: (id: number, patch: Partial<Omit<PartyRequirement, "id">>) => void;
  onToggleAllergen: (id: number, allergen: AllergenType) => void;
  onRemove: (id: number) => void;
}

function DietaryRequirementCard({
  requirement,
  index,
  maxPeople,
  onUpdate,
  onToggleAllergen,
  onRemove,
}: DietaryRequirementCardProps) {
  return (
    <Paper
      withBorder
      p="sm"
      radius="md"
      bg="var(--mh-bg-subtle)"
      style={{ borderColor: "var(--mh-border-subtle)" }}
    >
      <Stack gap="xs">
        <Group justify="space-between" align="center">
          <Text fw={700} size="sm" c="var(--mh-text-heading)">
            Requirement {index + 1}
          </Text>
          <Button
            type="button"
            variant="outline"
            color="red"
            size="compact-xs"
            aria-label={`Remove requirement ${index + 1}`}
            onClick={() => onRemove(requirement.id)}
          >
            Remove
          </Button>
        </Group>

        <NumberInput
          label="People"
          min={1}
          max={maxPeople}
          allowDecimal={false}
          value={
            requirement.peopleCount === ""
              ? ""
              : Number(requirement.peopleCount)
          }
          onChange={(val) =>
            onUpdate(requirement.id, {
              peopleCount: val === "" ? "" : String(val),
            })
          }
        />

        <Checkbox
          label="Important allergy  special care needed"
          checked={requirement.hasAllergies}
          onChange={(e) =>
            onUpdate(requirement.id, {
              hasAllergies: e.currentTarget.checked,
              allergens: e.currentTarget.checked ? requirement.allergens : [],
            })
          }
        />

        {requirement.hasAllergies && (
          <Fieldset
            legend="Select allergens"
            p="xs"
            bg="var(--mh-bg-surface)"
            style={{ borderColor: "var(--mh-border-input)" }}
          >
            <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="xs">
              {ALL_ALLERGENS.map((allergen) => (
                <Checkbox
                  key={allergen}
                  size="xs"
                  label={ALLERGEN_LABELS[allergen]}
                  checked={requirement.allergens.includes(allergen)}
                  onChange={() => onToggleAllergen(requirement.id, allergen)}
                />
              ))}
            </SimpleGrid>
          </Fieldset>
        )}

        <Textarea
          label={
            requirement.hasAllergies ? "Additional notes (optional)" : "Details"
          }
          rows={3}
          maxLength={500}
          placeholder={
            requirement.hasAllergies
              ? "e.g. severe reaction, cross-contamination note"
              : "e.g. vegetarian, vegan, no pork"
          }
          value={requirement.description}
          onChange={(e) =>
            onUpdate(requirement.id, {
              description: e.currentTarget.value,
            })
          }
        />
      </Stack>
    </Paper>
  );
}

export default DietaryRequirementCard;
