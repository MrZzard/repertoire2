import { describe, expect, it } from "vitest";
import { line } from "../test/lines";
import { START_KEY } from "./chess";
import { mergeData } from "./merge";
import {
  addLine,
  type ContentField,
  newRepertoire,
  onlyCardsChanged,
  REPERTOIRE_FIELDS,
  type Repertoire,
} from "./repertoire";
import { syncCards } from "./srs";
import { type AppData, EMPTY_DATA, type Profile } from "./store";
import { classify } from "./sync";

const profile = (id: string): Profile => ({
  id,
  name: id,
  color: "#000",
  ratings: [],
  speeds: [],
  updatedAt: 1,
});

/** App data holding one repertoire, with both players a profileId edit can point at. */
const PROFILES = [profile("p"), profile("q")];
const data = (r: Repertoire): AppData => ({
  ...EMPTY_DATA,
  profiles: PROFILES,
  repertoires: [r],
});

/** A repertoire with one line and its cards, as last saved at `updatedAt`. */
function rep(updatedAt = 10): Repertoire {
  const r = syncCards(
    addLine(
      { ...newRepertoire("p", "r", "white"), id: "r" },
      line(["e4", "e5"]),
    ),
  );
  return { ...r, updatedAt };
}

/** A new value for each content field, unlike the one `rep()` holds. A content field added to the table needs one here. */
const EDITS: { [K in ContentField]-?: NonNullable<Repertoire[K]> } = {
  profileId: "q",
  name: "renamed",
  side: "black",
  positions: addLine(rep(), line(["e4", "e5", "Nf3"])).positions,
  notes: { [START_KEY]: "a note" },
  shapes: { [START_KEY]: ["Ge2e4"] },
  engine: {
    x: { loss: 50, bestSan: "d4", bestCp: 20, depth: 18, at: 1 },
  },
  study: true,
  trainDepth: 3,
  paused: true,
  newMoves: 5,
  wholeLines: true,
};
const fields = Object.keys(EDITS) as ContentField[];

const edited = (r: Repertoire, field: ContentField): Repertoire => ({
  ...r,
  [field]: EDITS[field],
});

describe("which fields of a repertoire are edited, trained or bookkeeping", () => {
  it("FIELDS-TABLE: cards are training, id and the timestamps are meta, every other field is content", {
    tags: ["acceptance"],
  }, () => {
    expect(REPERTOIRE_FIELDS).toEqual({
      id: "meta",
      profileId: "content",
      name: "content",
      side: "content",
      positions: "content",
      notes: "content",
      shapes: "content",
      cards: "training",
      engine: "content",
      study: "content",
      trainDepth: "content",
      paused: "content",
      newMoves: "content",
      wholeLines: "content",
      createdAt: "meta",
      updatedAt: "meta",
    });
  });

  it.each(fields)(
    "EDIT-EACH-FIELD: onlyCardsChanged is false when only %s changed",
    { tags: ["acceptance"] },
    (field) => {
      const r = rep();
      expect(onlyCardsChanged(r, edited(r, field))).toBe(false);
    },
  );
  it.each(fields)(
    "EDIT-EACH-FIELD: classify calls it an edit when only %s changed",
    { tags: ["acceptance"] },
    (field) => {
      const r = rep();
      expect(classify(data(r), data(edited(r, field)))).toBe("edit");
    },
  );
  it("CLASSIFY-PROFILE: classify counts moving a repertoire to another player as an edit", {
    tags: ["acceptance"],
  }, () => {
    const r = rep();
    expect(classify(data(r), data({ ...r, profileId: "q" }))).toBe("edit");
  });
  it.each(fields)(
    "EDIT-EACH-FIELD: mergeData keeps an edit of only %s, though the other device saved later",
    { tags: ["acceptance"] },
    (field) => {
      const base = rep(10);
      const local = edited(base, field);
      const remote = { ...base, updatedAt: 20 };
      const merged = mergeData(data(local), data(remote), data(base));
      expect(merged.repertoires[0][field]).toEqual(EDITS[field]);
    },
  );
  it.each([
    { field: "study", value: false },
    { field: "paused", value: false },
    { field: "trainDepth", value: 0 },
  ] as const)(
    "KEY-CLASSIFY-TABLE: an absent $field equals $field $value, so writing it is no edit",
    { tags: ["acceptance"] },
    ({ field, value }) => {
      const base = rep(10);
      const local = { ...base, [field]: value };
      expect(onlyCardsChanged(base, local)).toBe(true);
      expect(classify(data(base), data(local))).toBe("training");
      const remote = { ...base, updatedAt: 20 };
      const merged = mergeData(data(local), data(remote), data(base));
      expect(merged.repertoires[0]).toBe(remote);
    },
  );
});
