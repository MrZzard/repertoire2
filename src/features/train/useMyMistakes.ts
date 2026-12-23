import { useMemo } from "react";
import { useApp } from "../../lib/storage/store";
import type { MistakeCard } from "../../lib/training/mistakes";

/** The mistake cards of the active profile. */
export function useMyMistakes(): MistakeCard[] {
  const all = useApp((s) => s.data.mistakes);
  const profileId = useApp((s) => s.data.activeProfileId);
  return useMemo(
    () => (all ?? []).filter((m) => m.profileId === profileId),
    [all, profileId],
  );
}
