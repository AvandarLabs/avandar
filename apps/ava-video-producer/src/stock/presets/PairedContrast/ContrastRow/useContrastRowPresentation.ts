import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getContrastRowPose } from "./getContrastRowPose";
import type { Input } from "../PairedContrast.schema.ts";

/** Values needed to derive this visual's layout and appearance. */
type Options = {
  row: Input["criteria"][number];
  index: number;
  frame: number;
  accent: string;
  isFocused: boolean;
  showBrackets: boolean;
};
/** Frames between neighbouring criteria arriving. */
const ROW_STAGGER_FRAMES = 12;
function _getLabelsFromCriterion({
  row,
  y,
  color,
}: {
  row: Readonly<Input["criteria"][number]>;
  y: number;
  color: Readonly<{ text: string; textMuted: string }>;
}) {
  return [
    {
      field: "label" as const,
      text: row.label,
      x: 480,
      y: y - 3,
      width: 144,
      fontSize: 14 as const,
      color: color.textMuted,
    },
    ...(["leftText", "rightText"] as const).map((field, side) => {
      return {
        field,
        text: row[field],
        x: 224 + side * 512,
        y: y - 9,
        width: 288,
        fontSize: 18 as const,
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
  isFocused: Options["isFocused"];
  showBrackets: Options["showBrackets"];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  y: number;
  stagger: number;
  entrance: number;
  rise: number;
  labels: ReturnType<typeof _getLabelsFromCriterion>;
};

/**
 * Returns row position, entrance progress, stagger, and label slots for
 * `ContrastRow`.
 */
export function useContrastRowPresentation({
  row,
  index,
  frame,
  accent,
  isFocused,
  showBrackets,
}: Readonly<Options>): Presentation {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const y = 274 + index * 100;
  const stagger = index * motion.scaleStagger(ROW_STAGGER_FRAMES);
  const { entrance, rise } = getContrastRowPose(frame, stagger, motion);
  const labels = _getLabelsFromCriterion({ row, y, color: tokens.color });
  return {
    row,
    frame,
    accent,
    isFocused,
    showBrackets,
    tokens,
    y,
    stagger,
    entrance,
    rise,
    labels,
  };
}
