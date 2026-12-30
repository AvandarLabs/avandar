import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./PeerContributionRecognition.schema";

type Artifact = Input["contributions"][number]["artifact"];

/** A repair's round corner before the corner style scales it. */
const REPAIR_CORNER = 24;
/** The roundest a card can be before its sides are gone. */
const ROUNDEST = 40;

/** Finds the corner radius of a card, which tells a repair from paper. */
export function useCardCorner(): (artifact: Artifact) => number {
  const { corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (artifact) => {
    const usual = artifact === "repair" ? REPAIR_CORNER : corner.chip;
    return Math.min(scales.corner(usual), ROUNDEST);
  };
}
