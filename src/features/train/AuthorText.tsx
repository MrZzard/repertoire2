import { moveNo } from "../../lib/games/analysis";
import { t } from "../../lib/i18n/i18n";
import {
  movesAt,
  type PathStep,
  type Repertoire,
} from "../../lib/repertoire/repertoire";
import type { TrainItem } from "../../lib/training/srs";

/** One thing the author wrote, with the move (or "Note") it belongs to. */
export interface Words {
  label: string;
  text: string;
}

function comment(rep: Repertoire, item: TrainItem): string | undefined {
  return movesAt(rep, item.from).find((m) => m.uci === item.uci)?.comment;
}

/** What the author wrote around a card: the comment on the opponent's move before it, the note on the position, and
 *  the comment on your move. */
export function authorWords(
  rep: Repertoire,
  item: TrainItem,
  path: PathStep[],
): { theirs?: Words; note?: Words; mine?: Words } {
  const last = path.at(-1);
  const theirs = last
    ? movesAt(rep, last.from)
        .find((m) => m.uci === last.uci)
        ?.comment?.trim()
    : undefined;
  const note = rep.notes[item.from]?.trim();
  const mine = comment(rep, item)?.trim();
  return {
    theirs:
      theirs && last
        ? { label: `${moveNo(last.ply)}${last.san}`, text: theirs }
        : undefined,
    note: note ? { label: t("tr.note"), text: note } : undefined,
    mine: mine
      ? { label: `${moveNo(path.length)}${item.san}`, text: mine }
      : undefined,
  };
}

/** The author's comments and notes, each with the move (or "Note") it belongs to. */
export function AuthorText({ words }: { words: (Words | undefined)[] }) {
  const shown = words.filter((w): w is Words => !!w);
  if (!shown.length) return null;
  return (
    <div className="stack author-text" style={{ gap: 4 }}>
      {shown.map((w) => (
        <div key={w.label} className="comment-text small">
          <b className="muted">{w.label}</b> {w.text}
        </div>
      ))}
    </div>
  );
}
