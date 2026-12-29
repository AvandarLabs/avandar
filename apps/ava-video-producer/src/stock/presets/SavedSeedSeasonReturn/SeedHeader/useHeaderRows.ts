import { useLabelRow, type LabelRow } from "../SeedLabel/useLabelRow";
import type { Input } from "../SavedSeedSeasonReturn.schema";

/** The room of all rows, which ends over the heads of the people. */
export const HEADER_ROOM = {
  /** Up to the crop on the right. */
  width: 660,
  /** Enough for the longest choice in the widest letters. */
  maxLines: 3,
  /** Where the lowest letters may reach. */
  bottom: 136,
};
/** The first baseline of the header. */
export const HEADER_TOP = 36;
/** From the end of a row to the baseline of the next one. */
const ROW_STEP = 20;

/**
 * The rows of the header. They leave room for the longest season, so that
 * nothing moves when the season changes.
 */
export function useHeaderRows({
  cultivator,
  seasons,
}: Readonly<Pick<Input, "cultivator" | "seasons">>): LabelRow[] {
  const season = useLabelRow({
    step: "2xl",
    texts: Object.values(seasons),
    y: HEADER_TOP,
    room: HEADER_ROOM,
    linesForLarger: 1,
  });
  const actor = useLabelRow({
    step: "xs",
    texts: [cultivator.label],
    y: season.bottom + ROW_STEP,
    room: HEADER_ROOM,
    linesForLarger: 1,
  });
  const choice = useLabelRow({
    step: "md",
    texts: [cultivator.choiceLabel],
    y: actor.bottom + ROW_STEP,
    room: HEADER_ROOM,
    linesForLarger: 2,
  });
  return [season, actor, choice];
}
