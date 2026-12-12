import { Button, Group, Stack, Text, Title } from "@mantine/core";
import type { AllergenType } from "../../dto/ReservationDTO";
import type { PartyRequirement } from "../../utils/dietaryRequirements";
import DietaryRequirementCard from "./DietaryRequirementCard";

interface DietaryRequirementsSectionProps {
  requirements: PartyRequirement[];
  title?: string;
  subtitle?: string;
  addLabel?: string;
  maxPeople?: number;
  onAdd: () => void;
  onUpdate: (id: number, patch: Partial<Omit<PartyRequirement, "id">>) => void;
  onToggleAllergen: (id: number, allergen: AllergenType) => void;
  onRemove: (id: number) => void;
}

function DietaryRequirementsSection({
  requirements,
  title = "Dietary requirements (optional)",
  subtitle = "Add allergies or food preferences for guests.",
  addLabel = "+ Add group",
  maxPeople,
  onAdd,
  onUpdate,
  onToggleAllergen,
  onRemove,
}: DietaryRequirementsSectionProps) {
  return (
    <Stack gap="sm" component="section" aria-label={title}>
      <Group justify="space-between" align="flex-start" gap="sm">
        <div>
          <Title order={2} fz={17} c="var(--mh-text-heading)">
            {title}
          </Title>
          <Text size="xs" c="var(--mh-text-muted)">
            {subtitle}
          </Text>
        </div>
        <Button type="button" variant="light" size="xs" onClick={onAdd}>
          {addLabel}
        </Button>
      </Group>

      {requirements.map((requirement, index) => (
        <DietaryRequirementCard
          key={requirement.id}
          requirement={requirement}
          index={index}
          maxPeople={maxPeople}
          onUpdate={onUpdate}
          onToggleAllergen={onToggleAllergen}
          onRemove={onRemove}
        />
      ))}
    </Stack>
  );
}

export default DietaryRequirementsSection;
