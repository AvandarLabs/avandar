import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getSingleLineSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CALLOUT } from "./BarRace.constants";
import type { TextFitHint } from "../../textFit/textFit.types";

/**
 * Checks a callout's value where it stands for the whole clip. It is already
 * set in a size that has room for every figure, so only a font that cannot
 * draw the figure is refused. Returns nothing if one is.
 */
export function useCalloutValueFit({
  barIndex,
  text,
  y,
  size,
}: Readonly<{
  barIndex: number;
  text: string;
  /** Baseline of the value. */
  y: number;
  /** The size the value is set in, if not the theme's own. */
  size: number | undefined;
}>): TextFitHint | undefined {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.code;
  const collector = useTextFitCollector();
  const slotId = `bars.${barIndex}.value`;
  const hint = { skip: true, slotId };
  const slot = getSingleLineSlotFromHint({
    item: "bar-race",
    tokenPath: "text.graphic.code",
    fontSize: size ?? role.fontSize,
    x: CALLOUT.textX,
    hint: { ...CALLOUT.valueHint, slotId, fieldPath: ["bars", barIndex] },
    ...{ role, text, y },
  });
  if (VIDEO_FONT_REGISTRY[role.fontId].source !== "curated") {
    // Classic leaves the value unbounded and still records its font.
    collector?.report({ ...slot, text: "" });
    return hint;
  }
  return measureSlotForPaint({ collector, slot }) ? hint : undefined;
}
