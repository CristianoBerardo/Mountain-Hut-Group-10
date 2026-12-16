import type { AllergenGroupDTO, AllergenType } from "../dto/ReservationDTO";
import {
  ALLERGEN_LABELS,
  AllergenType as AllergenValues,
} from "../dto/ReservationDTO";

export const ALL_ALLERGENS = Object.values(AllergenValues);

export interface PartyRequirement {
  id: number;
  peopleCount: string;
  hasAllergies: boolean;
  allergens: AllergenType[];
  description: string;
}

export function createEmptyRequirement(id: number): PartyRequirement {
  return {
    id,
    peopleCount: "1",
    hasAllergies: false,
    allergens: [],
    description: "",
  };
}

export function formatAllergens(allergens: AllergenType[]): string {
  return allergens.map((a) => ALLERGEN_LABELS[a]).join(", ");
}

export function formatRequirements(requirements: PartyRequirement[]): string {
  return requirements
    .filter(
      (r) =>
        r.description.trim() || (r.hasAllergies && r.allergens.length > 0),
    )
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

export function buildAllergenPayload(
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

export function buildPreferencesPayload(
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
