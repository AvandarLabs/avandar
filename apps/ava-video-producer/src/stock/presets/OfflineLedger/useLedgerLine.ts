import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/**
 * The theme's line for each part of the ledger, and the widest it may get
 * before it runs into what stands next to it.
 */
const LINES = {
  /** Around the device, between the drawer in it and the caption under it. */
  casing: { role: "default", widest: 8 },
  /** Around the drawer, between its lip and the casing's bottom edge. */
  emphasis: { role: "emphasis", widest: 6 },
  /** Around an entry's mark, on its row and on its smaller impression. */
  mark: { role: "emphasis", widest: 6 },
  /** The two lines of writing on an impression, 6 units apart. */
  writing: { role: "default", widest: 4.5 },
  /** A row's writing while labels are off, over the row's rule. */
  unlabeledRow: { role: "emphasis", widest: 12 },
  /** The connection arc, between the casing and the dot under it. */
  arc: { role: "default", widest: 6 },
} as const;

/**
 * How wide one part of `OfflineLedger` is drawn: as the theme says, as long
 * as that leaves everything next to it clear.
 */
export function useLedgerLine(part: keyof typeof LINES): number {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { role, widest } = LINES[part];
  return Math.min(scales.stroke(stroke[role]), widest);
}
