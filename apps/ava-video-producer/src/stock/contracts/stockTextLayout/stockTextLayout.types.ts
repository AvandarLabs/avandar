import type {
  TextBounds,
  TextIssue,
  TextLayout,
  TextStyle,
} from "../../../textMetrics/textMetrics.types";
import type { ClassicThemeTextStyle } from "../../../textMetrics/theme/theme.types";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";

/** An available rectangle in authored viewBox units, before output scaling. */
export type StockTextRectangle = Readonly<{
  x: number;
  y: number;
  width: number;
  height: number;
}>;

/** Authored identity retained by diagnostics and optional SVG annotations. */
export type TextSlotIdentity = Readonly<{
  item: string;
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  tokenPath: string;
}>;

/**
 * A declared fixed stock slot, for example a repeated row label. Dimensions
 * are unscaled authored viewBox units. x/y locate the first alphabetic
 * baseline. Later lines keep their measured line-box baseline offsets.
 */
type TextSlotGeometry = TextSlotIdentity &
  Readonly<{
    /** Historical admission only. Excluded from paint/dependency audits. */
    purpose?: "classic-validation";
    text: string;
    role: Readonly<ResolvedTypeStyle>;
    fontSize: number;
    x: number;
    y: number;
    width: number;
    height?: number;
    anchor?: "start" | "middle" | "end";
    /**
     * At most 64 legal animation witnesses. Generic checks retain this
     * slot identity.
     */
    envelopeTexts?: readonly string[];
    /** A consumer cannot certify this complete formatted numeric domain. */
    unsupportedNumericDomain?: Readonly<{ minimum: number; maximum: number }>;
    /** Generic anchored ink clearance. Classic ignores this rectangle. */
    availableBounds?: StockTextRectangle;
    /** No verified generic interior or neighboring clearance for this shape. */
    unsupportedGeometry?:
      | "rough-pill"
      | "rough-shape"
      | "rough-box"
      | "rough-edge"
      | "legacy-neighbor"
      | "scale-arrive"
      | "text-effect";
    /** Actual token responsible for an explicitly unsupported geometry. */
    unsupportedGeometryField?: string;
    /** Related paint whose local clearance cannot be certified. */
    unsupportedNeighbors?: readonly TextSlotIdentity[];
  }>;

/** Authored fixed-size wrapping, for example a fitted stock label. */
export type WrappedTextSlot = TextSlotGeometry &
  Readonly<{
    policy?: "wrap";
    maxLines: number;
    normalizeWhitespace?: boolean;
    breakLongWords?: boolean;
    /**
     * Literal-spacing labels keep their authored gap and unbounded Classic
     * admission.
     */
    preserveTokens?: Readonly<{ lineGap: number }>;
  }>;

/**
 * Explicit checked drawing context. Unmarked contexts retain identity-only use.
 */
export type CheckedWrappedTextSlotContext = WrappedTextSlot &
  Readonly<{ checked: true }>;

/** One literal authored line at any positive size, without wrapping. */
export type SingleLineTextSlot = TextSlotGeometry &
  Readonly<{
    policy: "single-line";
    /** Exact data preserves case and paints whitespace as measured markers. */
    displayPolicy?: "literal-data";
    maxLines?: never;
    normalizeWhitespace?: never;
    breakLongWords?: never;
    classicReference?: ClassicTextSlotReference;
    /**
     * Animated counters retain their frozen classic admission policy.
     * Generic always measures current text and the full optional envelope.
     */
    classicValidation?:
      | Readonly<{ policy: "target"; text: string }>
      | Readonly<{
          policy: "unbounded";
          /** Preserve raw SVG source whitespace in Classic only. */
          allowParagraphs?: true;
        }>;
  }>;

/**
 * Frozen schema width policy for a legacy slot whose paint role differs.
 * Generic measurement always uses the actual effective role and size.
 */
export type ClassicTextSlotReference = Readonly<{
  fontId: "arial" | "courier";
  fontSize: number;
  /** Frozen admission width when the painted run has different clearance. */
  width?: number;
}>;

/** Explicit wrapping or literal single-line geometry in authored units. */
export type TextSlot = WrappedTextSlot | SingleLineTextSlot;

/** Shared slot result, with classic paint kept separate from generic runs. */
export type StockTextLayout = Readonly<{
  slot: TextSlot;
  width: number;
  height: number;
}> &
  (
    | Readonly<{
        profile: "classic";
        style: Readonly<ClassicThemeTextStyle>;
        lines: readonly string[];
      }>
    | Readonly<{
        profile: "generic";
        style: Readonly<TextStyle>;
        layout: Readonly<TextLayout>;
        /** Union of primary and legal witnesses in line-box coordinates. */
        envelope?: Readonly<{
          bounds: TextBounds;
          inkBounds?: TextBounds;
          width: number;
          height: number;
        }>;
      }>
  );

/**
 * Local coordinates a painter draws a measured layout at, when an SVG group
 * supplies part of the pose. An axis left undefined keeps the measured one.
 */
export type PaintedTextPosition = Readonly<{ x?: number; y?: number }>;

/** A contextual measurement failure usable by editors without a renderer. */
export type TextSlotIssue = TextSlotIdentity &
  Readonly<TextIssue> &
  Readonly<{
    fontId: string;
    instanceId: string;
    availableWidth: number;
    availableHeight?: number;
    availableLines: number;
    /**
     * Classic failures preserve their public error text verbatim. A
     * motion-curve refusal names the curve that can leave the 0 to 1 range.
     */
    message?: string;
    /** Related paint that prevents certification of the target geometry. */
    relatedSlots?: readonly TextSlotIdentity[];
  }>;

/** Complete geometry or contextual failures for one declared slot. */
export type StockTextLayoutResult =
  | Readonly<{ ok: true; value: StockTextLayout }>
  | Readonly<{ ok: false; issues: readonly TextSlotIssue[] }>;

/**
 * Declared-slot results for Node preflight. An empty slot list explicitly
 * represents text-free content, not catalog coverage.
 */
export type TextFitReport = Readonly<{
  item: string;
  ok: boolean;
  layouts: Readonly<Record<string, StockTextLayout>>;
  issues: readonly TextSlotIssue[];
}>;
