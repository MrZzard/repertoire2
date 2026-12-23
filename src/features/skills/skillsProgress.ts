import {
  EMPTY_PROGRESS,
  type EndgameProgress,
} from "../../lib/skills/endgames/progress";
import type { TacticsProgress } from "../../lib/skills/tactics/progress";
import { activeProfile, useApp } from "../../lib/storage/store";

// The active player's Skills progress, which the Overview shows too. Kept apart from the Skills view so the Overview
// does not bring that view's code into the first load (#7).

/** The active player's endgame progress (empty for someone who has not started). */
export function useEndgameProgress(): EndgameProgress {
  return useApp((s) => activeProfile(s)?.endgames) ?? EMPTY_PROGRESS;
}

/** The active player's tactics progress (none for someone who has not started). */
export function useTactics(): TacticsProgress | undefined {
  return useApp((s) => activeProfile(s)?.tactics);
}
