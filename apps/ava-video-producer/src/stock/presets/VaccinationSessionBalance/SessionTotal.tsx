import { SceneLabel } from "./SceneLabel";
import { SessionTotalValue } from "./SessionTotalValue";
import { useTotalValueWidth } from "./useTotalValueWidth";
import type { Input } from "./VaccinationSessionBalance.schema";
import type { ComponentProps, ReactNode } from "react";

type Props = Pick<
  ComponentProps<typeof SessionTotalValue>,
  "slotId" | "field" | "x" | "value"
> & {
  copyField: Extract<keyof Input["copy"], "unit" | "people">;
  caption: string;
  /** Space the value takes before its caption, unless it needs more. */
  valueRoom: number;
  /** Where the caption's space ends. */
  right: number;
};

/** Values and captions share one baseline below every region. */
const BASELINE = 563;
/** Least space between a value and its caption. */
const CAPTION_GAP = 10;
const MAX_CAPTION_WIDTH = 320;

/**
 * One total with its caption beside it, which moves along when the theme
 * sets a wider value. `SessionTotals` draws one for the units and one for
 * the people.
 */
export function SessionTotal({
  copyField,
  caption,
  valueRoom,
  right,
  ...value
}: Readonly<Props>): ReactNode {
  const valueWidth = useTotalValueWidth(value.value);
  const captionX = value.x + Math.max(valueRoom, valueWidth + CAPTION_GAP);
  return (
    <>
      <SessionTotalValue {...value} y={BASELINE} />
      <SceneLabel
        fit={{ slotId: `copy.${copyField}`, fieldPath: ["copy", copyField] }}
        text={caption}
        x={captionX}
        y={BASELINE}
        width={Math.min(MAX_CAPTION_WIDTH, right - captionX)}
      />
    </>
  );
}
