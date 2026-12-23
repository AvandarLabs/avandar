import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  CONTRAST_LABEL_TEXT,
  CONTRAST_VALUE_TEXT,
} from "../ContrastRowLayout/getContrastRowLayout";
import { getContrastRowPose } from "./getContrastRowPose";
import type { Input } from "../PairedContrast.schema.ts";
import type { ContrastRowLayout } from "../ContrastRowLayout/getContrastRowLayout";

/** Values needed to derive this visual's layout and appearance. */
type Options = {
  row: Input["criteria"][number];
  index: number;
  frame: number;
  accent: string;
  layout: ContrastRowLayout;
  isFocused: boolean;
  showBrackets: boolean;
};
/** Frames between neighbouring criteria arriving. */
const ROW_STAGGER_FRAMES = 12;
function _getLabelsFromCriterion({
  row,
  layout,
  color,
}: {
  row: Readonly<Input["criteria"][number]>;
  layout: Readonly<ContrastRowLayout>;
  color: Readonly<{ text: string; textMuted: string }>;
}) {
  return [
    {
      field: "label" as const,
      text: row.label,
      x: 480,
      y: layout.labelBaseline,
      width: CONTRAST_LABEL_TEXT.width,
      fontSize: CONTRAST_LABEL_TEXT.fontSize,
      color: color.textMuted,
    },
    ...(["leftText", "rightText"] as const).map((field, side) => {
      return {
        field,
        text: row[field],
        x: 224 + side * 512,
        y: layout.valueBaseline,
        width: CONTRAST_VALUE_TEXT.width,
        fontSize: CONTRAST_VALUE_TEXT.fontSize,
        color: color.text,
      };
    }),
  ];
}

/** Layout and appearance values returned for the current frame. */
type Presentation = {
  row: Options["row"];
  frame: Options["frame"];
  accent: Options["accent"];
  layout: Options["layout"];
  isFocused: Options["isFocused"];
  showBrackets: Options["showBrackets"];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  stagger: number;
  entrance: number;
  rise: number;
  labels: ReturnType<typeof _getLabelsFromCriterion>;
};

/**
 * Returns row position, entrance progress, stagger, and label slots for
 * `ContrastRow`. The stagger is clamped to its authored length so the
 * last row still settles inside the pair reveal window at slow tempos.
 */
export function useContrastRowPresentation({
  row,
  index,
  frame,
  accent,
  layout,
  isFocused,
  showBrackets,
}: Readonly<Options>): Presentation {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const staggerStep = Math.min(
    motion.scaleStagger(ROW_STAGGER_FRAMES),
    ROW_STAGGER_FRAMES,
  );
  const stagger = index * staggerStep;
  const { entrance, rise } = getContrastRowPose(frame, stagger, motion);
  const labels = _getLabelsFromCriterion({ row, layout, color: tokens.color });
  return {
    row,
    frame,
    accent,
    layout,
    isFocused,
    showBrackets,
    tokens,
    stagger,
    entrance,
    rise,
    labels,
  };
}
