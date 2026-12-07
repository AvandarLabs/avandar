import type {
  ClassicTextSlotReference,
  SingleLineTextSlot,
  StockTextRectangle,
  StockTextLayoutResult,
  TextFitReport,
  TextSlot,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../primitives/getBoundsClearedOfObstacles";

/**
 * A rounded rectangle, circle or square box that encloses a text line. The
 * allowed rectangle is the box inside its stroke and, for rounded corners,
 * inside the inset the measured text needs to clear the corner arcs.
 */
export type TextFitContainer = {
  left: number;
  top: number;
  width: number;
  height: number;
  radius: number;
  /** Half the stroke width. */
  stroke: number;
};

/** Marks a hint whose classic admission checks only the width budget. */
export type TextFitWidthOnlyValidation = { policy: "width-only" };

/**
 * Optional facts a drawing site adds to a text primitive so the measurement it
 * reports to the collector can check more than the run's own width. Every
 * field is local geometry or identity the call site already knows.
 */
export type TextFitHint = {
  /** The preset the text belongs to, for drawing-time failure messages. */
  item?: string;
  /** Stable identity across frames. Defaults to the role and the text. */
  slotId?: string;
  fieldPath?: ReadonlyArray<string | number>;
  /** Width budget for the line. Defaults to the 960 unit stock canvas. */
  width?: number;
  /** Ink and advance must stay inside this rectangle. */
  bounds?: StockTextRectangle;
  /** Enclosing box. Single-line slots may also intersect it with `bounds`. */
  container?: TextFitContainer;
  /** Legal animation witnesses, for example every counter state. */
  envelopeTexts?: readonly string[];
  classicReference?: ClassicTextSlotReference;
  /**
   * The classic admission rule. `width-only` states that classic has no rule
   * beyond the width budget.
   */
  classicValidation?:
    | SingleLineTextSlot["classicValidation"]
    | TextFitWidthOnlyValidation;
  unsupportedGeometry?: TextSlot["unsupportedGeometry"];
  /** Specific theme field responsible for unsupported geometry. */
  unsupportedGeometryField?: TextSlot["unsupportedGeometryField"];
  /** A parent primitive already reported this line under its own slot. */
  skip?: boolean;
};

/** Collects the measurements of every text primitive that renders under it. */
export type TextFitCollector = {
  item: string;
  /** Marks which sampled frame the following reports belong to. */
  setFrame: (frame: number) => void;
  /**
   * A view of this collector that records painted shapes. Shapes report
   * nothing unless a preset opts in with `TextFitObstacles`, because boxes are
   * reported in local coordinates and only scopes that mirror a transform
   * keep them correct.
   */
  withObstacles: () => TextFitCollector;
  /**
   * Records a painted shape. Text reported after it in the same frame is
   * unaffected. Text reported before it must clear its box.
   */
  reportObstacle: (box: StockObstacleBox) => void;
  /** Measures one slot, records the verdict and returns it. */
  report: (
    slot: TextSlot,
    options?: Readonly<{ clearsObstacles?: boolean }>,
  ) => StockTextLayoutResult;
  /** Issue frames keyed `slotId|reason`, in sampled order. */
  getIssueFrames: () => ReadonlyMap<string, readonly number[]>;
  toReport: (revision: string | number) => TextFitReport;
};
