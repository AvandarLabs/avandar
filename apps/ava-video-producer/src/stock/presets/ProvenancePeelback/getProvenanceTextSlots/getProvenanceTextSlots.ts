import { makeVideoShapeScalesFromSemanticTokens } from "../../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { PROVENANCE_CARD_CORNER } from "../ProvenanceTextGeometry";
import { getProvenanceSourceSlots } from "./getProvenanceSourceSlots";
import { getProvenanceSummarySlots } from "./getProvenanceSummarySlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ProvenancePeelback.schema";

type ProvenanceSlotContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  canvas: Readonly<{ width: number; height: number }>;
};

/**
 * Declares every enabled `ProvenancePeelback` summary, citation tab, and
 * source passage slot for `provenancePeelbackContract` and
 * `ProvenancePeelback`.
 */
export function getProvenanceTextSlots({
  input,
  theme,
}: Readonly<ProvenanceSlotContext>): readonly TextSlot[] {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const cardCorner = scales.corner(PROVENANCE_CARD_CORNER);
  const hairlineHalf = scales.stroke(theme.semantic.stroke.hairline) / 2;
  return [
    ...getProvenanceSummarySlots({ input, theme, cardCorner, hairlineHalf }),
    ...getProvenanceSourceSlots({ input, theme, cardCorner, hairlineHalf }),
  ];
}
