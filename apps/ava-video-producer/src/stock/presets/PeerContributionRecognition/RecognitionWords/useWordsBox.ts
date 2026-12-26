import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { Input } from "../PeerContributionRecognition.schema";

/** The box of the words, with the weight and the corners of its edge. */
export type WordsBox = TextFitContainer & { stroke: number; radius: number };

const BOX = { left: 310, top: 30, width: 590, height: 90 };
/** Spoken and written corners before the corner style scales them. */
const CORNERS = { spoken: 20, note: 2 };

/** Shapes the box of the words: round for speech, sharp for paper. */
export function useWordsBox(form: Input["acknowledgment"]["form"]): WordsBox {
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const stroke = useCappedStroke("default");
  const radius = Math.min(scales.corner(CORNERS[form]), BOX.height / 2);
  return { ...BOX, stroke, radius };
}
