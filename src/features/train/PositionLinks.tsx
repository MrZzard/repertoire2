import {
  lichessAnalysisUrl,
  type PlayedMove,
  type Side,
} from "../../lib/chess/chess";
import { t, useLang } from "../../lib/i18n/i18n";
import { useApp } from "../../lib/storage/store";
import { Icon } from "../../ui/Icon";

/** The position on the board, elsewhere: on the build board (this ends the session; progress so far is saved)
 *  or on the Lichess analysis board in a new tab (the session goes on). */
export function PositionLinks({
  line,
  positionKey,
  orientation,
  build = true,
}: {
  line: PlayedMove[];
  positionKey: string;
  orientation: Side;
  build?: boolean;
}) {
  useLang();
  const openLine = useApp((s) => s.openLine);
  return (
    <div className="row wrap" style={{ gap: 6 }}>
      {build && (
        <button
          type="button"
          className="btn sm ghost"
          onClick={() => openLine(line)}
          title={t("tr.openBuildTitle")}
        >
          <Icon name="board" size={14} /> {t("tr.openBuild")}
        </button>
      )}
      <a
        className="btn sm ghost"
        href={lichessAnalysisUrl(positionKey, orientation, line.length)}
        target="_blank"
        rel="noreferrer"
        title={t("tr.lichessTitle")}
      >
        <Icon name="external" size={14} /> {t("tr.lichess")}
      </a>
    </div>
  );
}
