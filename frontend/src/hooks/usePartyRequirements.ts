import { useState } from "react";
import type { AllergenType } from "../dto/ReservationDTO";
import {
  createEmptyRequirement,
  type PartyRequirement,
} from "../utils/dietaryRequirements";

let nextRequirementId = 1;

/**
 * Shared state and updaters for optional party dietary requirements
 * used across both hiker booking and employee reservation pages.
 */
export function usePartyRequirements(onMutate?: () => void) {
  const [requirements, setRequirements] = useState<PartyRequirement[]>([]);

  function addRequirement() {
    setRequirements((prev) => [
      ...prev,
      createEmptyRequirement(nextRequirementId++),
    ]);
  }

  function updateRequirement(
    id: number,
    patch: Partial<Omit<PartyRequirement, "id">>,
  ) {
    setRequirements((prev) =>
      prev.map((req) => (req.id === id ? { ...req, ...patch } : req)),
    );
    onMutate?.();
  }

  function toggleAllergen(id: number, allergen: AllergenType) {
    setRequirements((prev) =>
      prev.map((req) => {
        if (req.id !== id) return req;
        const exists = req.allergens.includes(allergen);
        return {
          ...req,
          allergens: exists
            ? req.allergens.filter((a) => a !== allergen)
            : [...req.allergens, allergen],
        };
      }),
    );
    onMutate?.();
  }

  function removeRequirement(id: number) {
    setRequirements((prev) => prev.filter((req) => req.id !== id));
    onMutate?.();
  }

  function resetRequirements() {
    setRequirements([]);
  }

  return {
    requirements,
    addRequirement,
    updateRequirement,
    toggleAllergen,
    removeRequirement,
    resetRequirements,
  };
}
