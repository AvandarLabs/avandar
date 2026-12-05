import { Motion } from "../../../motion";
import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { FitText } from "../../primitives/FitText/FitText";
import { SketchedShape } from "../../primitives/SketchedShape";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { buildSlotIssuesMessage } from "../../textFit/buildSlotIssuesMessage";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { Props } from "./ArgumentBridge";
import type { ReactNode } from "react";
/** Frames the conclusion takes to rise into place. */
const RISE_FRAMES = 24;
const CONCLUSION_TEXT = {
  x: 480,
  y: 162,
  width: 800,
  fontSize: 24,
  maxLines: 4,
  anchor: "middle",
  breakLongWords: true,
  normalizeWhitespace: true,
} as const;

function useConclusionFit(text: string, rise: number): TextFitHint | undefined {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const collector = useTextFitCollector();
  const hint = { slotId: "conclusion", fieldPath: ["conclusion"] };
  if (VIDEO_FONT_REGISTRY[role.fontId].source !== "curated") {
    return hint;
  }
  const slot = getWrappedSlotFromHint({
    ...CONCLUSION_TEXT,
    y: CONCLUSION_TEXT.y + rise,
    item: "argument-bridge",
    tokenPath: "text.graphic.data",
    text,
    role,
    hint: { ...hint, bounds: STOCK_TEXT_CANVAS },
  });
  const measured = collector
    ? collector.report(slot)
    : getStockTextLayoutFromSlot(slot);
  if (!measured.ok && !collector) {
    throw new Error(buildSlotIssuesMessage(measured.issues));
  }
  return measured.ok ? { ...hint, skip: true } : undefined;
}
/** The authored conclusion rises above the completed support deck. */
export function ArgumentConclusion({
  frame,
  input,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const conclusion = Motion.ramp({
    frame,
    at: 84,
    dur: motion.scale(RISE_FRAMES),
    easing: motion.travel.easing,
  });
  const rise = Motion.mix({ t: conclusion, from: 18, to: 0 });
  const fit = useConclusionFit(input.conclusion, rise);
  return (
    <>
      <g
        data-conclusion="true"
        opacity={conclusion}
        transform={`translate(0 ${rise})`}
      >
        {fit ? (
          <FitText {...CONCLUSION_TEXT} text={input.conclusion} fit={fit} />
        ) : null}
        <SketchedShape
          shape={{ kind: "path", d: "M400 266 H560 M480 266 V278" }}
          profile={tokens.sketch.shape}
          stroke={tokens.color.line}
          fill="none"
        />
      </g>
    </>
  );
}
