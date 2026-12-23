import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../SchoolTransitionRehearsal.schema.ts";

/** Values needed to derive this visual's layout and appearance. */
type Options = { input: Input; learnerX: number; accent: string };

/** Layout and appearance values returned for the current frame. */
type Presentation = {
  input: Options["input"];
  learnerX: Options["learnerX"];
  accent: Options["accent"];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  strip: { x: number; y: number; width: number; height: number; rx: number };
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
};

/**
 * Returns the learner position, action strip rectangle, and theme values for
 * `PracticeStrip`, `PracticeActionLabels`.
 */
export function usePracticeStripPresentation({
  input,
  learnerX,
  accent,
}: Readonly<Options>): Presentation {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strip = {
    x: learnerX - 160,
    y: 430,
    width: 320,
    height: 100,
    rx: scales.corner(5),
  };
  return { input, learnerX, accent, tokens, scales, strip };
}
