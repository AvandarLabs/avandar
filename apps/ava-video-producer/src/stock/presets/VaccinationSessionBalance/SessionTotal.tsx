import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SceneLabel } from "./SceneLabel";
import { SESSION_GEOMETRY } from "./sessionGeometry.constants";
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
/** Height of a digit as a share of its font size. */
const DIGIT_HEIGHT = 0.73;
/** Space above the digits for the used panel's heaviest line, and to spare. */
const PANEL_GAP = 6.5;
/**
 * The largest figures that stay below the used panel. At this size the
 * longest equation still leaves its caption three full lines.
 */
const MAX_FONT_SIZE =
  (BASELINE - SESSION_GEOMETRY.usedPanel.bottom - PANEL_GAP) / DIGIT_HEIGHT;

/**
 * One total with its caption beside it, which moves along when the theme
 * sets a wider value. The value takes the theme's size up to the largest
 * one that fits the row. `SessionTotals` draws one for the units and one for
 * the people.
 */
export function SessionTotal({
  copyField,
  caption,
  valueRoom,
  right,
  ...value
}: Readonly<Props>): ReactNode {
  const themeFontSize = GraphicThemeHooks.useGraphicFontSize("28");
  const fontSize = Math.min(themeFontSize, MAX_FONT_SIZE);
  const valueWidth = useTotalValueWidth({ value: value.value, fontSize });
  const captionX = value.x + Math.max(valueRoom, valueWidth + CAPTION_GAP);
  return (
    <>
      <SessionTotalValue {...value} y={BASELINE} fontSize={fontSize} />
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
