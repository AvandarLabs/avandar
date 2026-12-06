import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type LegendState = { text: string; fieldPath: readonly string[] };
type Props = {
  states: readonly [LegendState, LegendState];
  isNormalized: boolean;
  slotId: string;
  x: number;
  y: number;
  width: number;
  labelSize: number;
};

function _getLegendSlot(
  props: Readonly<Props>,
  role: ReturnType<
    typeof GraphicThemeHooks.useGraphicTokens
  >["text"]["graphic"]["data"],
) {
  const { states, isNormalized, slotId, labelSize, ...position } = props;
  const active = states[isNormalized ? 1 : 0];
  const alternate = states[isNormalized ? 0 : 1];
  const slot = getWrappedSlotFromHint({
    item: "population-normalized-map",
    tokenPath: "text.graphic.data",
    role,
    text: active.text,
    fontSize: labelSize,
    ...position,
    maxLines: 1,
    normalizeWhitespace: true,
    breakLongWords: true,
    hint: { slotId, fieldPath: active.fieldPath },
  });
  // Attribute a failing hidden state to its own editable field.
  const alternateFails =
    VIDEO_FONT_REGISTRY[role.fontId].source === "curated" &&
    !getTextFitInsideOwnBounds({ ...slot, ...alternate }).ok;
  return {
    ...slot,
    fieldPath: alternateFails ? alternate.fieldPath : active.fieldPath,
    envelopeTexts: states.map(({ text }) => {
      return text;
    }),
  };
}

/** Checks both legend states while painting the current wrapped label. */
export function PopulationLegendValue(props: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const collector = useTextFitCollector();
  const slot = _getLegendSlot(props, role);
  const fitted = measureSlotForPaint({ collector, slot });
  if (!fitted) {
    return null;
  }
  return fitted.profile === "classic" ? (
    <ClassicFitText fitted={fitted} color={role.color} />
  ) : (
    <GenericFitText fitted={fitted} color={role.color} slotId={slot.slotId} />
  );
}
