import { getPdfGridHeadingSlots } from "./getPdfGridHeadingSlots";
import { getPdfGridRegionSlots } from "./getPdfGridRegionSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../PdfGridReconstruction.schema";

type PdfGridSlotContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  canvas: Readonly<{ width: number; height: number }>;
};

/**
 * Declares every enabled `PdfGridReconstruction` heading, column header, and
 * literal cell line slot for `pdfGridReconstructionContract` and
 * `PdfGridReconstruction`.
 */
export function getPdfGridTextSlots({
  input,
  theme,
}: Readonly<PdfGridSlotContext>): readonly TextSlot[] {
  return [
    ...getPdfGridHeadingSlots({ input, theme }),
    ...getPdfGridRegionSlots({ input, theme, isResult: false }),
    ...getPdfGridRegionSlots({ input, theme, isResult: true }),
  ];
}
