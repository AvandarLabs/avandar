import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useLedgerLine } from "./useLedgerLine";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./OfflineLedger.schema";

/** A tablet or laptop casing's corner before the corner style scales it. */
const DEVICE_CORNER = 22;

/** Returns the drawn casing's interior and stroke in canvas coordinates. */
export function useLedgerCasingContainer(
  shape: Input["deviceShape"],
): TextFitContainer {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useLedgerLine("casing");
  return {
    left: 156,
    top: 104,
    width: 648,
    height: 390,
    radius: scales.corner(
      shape === "notebook" ? tokens.corner.chip : DEVICE_CORNER,
    ),
    stroke: strokeWidth / 2,
  };
}
