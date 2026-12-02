import type {
  ClassicTextSlotReference,
  SingleLineTextSlot,
  StockTextRectangle,
  StockTextLayoutResult,
  TextFitReport,
  TextSlot,
} from "../contracts/stockTextLayout/stockTextLayout.types";

/**
 * Optional facts a drawing site adds to a text primitive so the measurement it
 * reports to the collector can check more than the run's own width. Every
 * field is local geometry or identity the call site already knows.
 */
export type TextFitHint = Readonly<{
  /** Stable identity across frames. Defaults to the role and the text. */
  slotId?: string;
  fieldPath?: ReadonlyArray<string | number>;
  /** Width budget for the line. Defaults to the 960 unit stock canvas. */
  width?: number;
  /** Ink and advance must stay inside this rectangle. */
  bounds?: StockTextRectangle;
  /** Legal animation witnesses, for example every counter state. */
  envelopeTexts?: readonly string[];
  classicReference?: ClassicTextSlotReference;
  classicValidation?: SingleLineTextSlot["classicValidation"];
  unsupportedGeometry?: TextSlot["unsupportedGeometry"];
  /** A parent primitive already reported this line under its own slot. */
  skip?: boolean;
}>;

/** Collects the measurements of every text primitive that renders under it. */
export type TextFitCollector = Readonly<{
  item: string;
  /** Marks which sampled frame the following reports belong to. */
  setFrame: (frame: number) => void;
  /** Measures one slot, records the verdict and returns it. */
  report: (slot: TextSlot) => StockTextLayoutResult;
  /** Issue frames keyed `slotId|reason`, in sampled order. */
  getIssueFrames: () => ReadonlyMap<string, readonly number[]>;
  toReport: (revision: string | number) => TextFitReport;
}>;
