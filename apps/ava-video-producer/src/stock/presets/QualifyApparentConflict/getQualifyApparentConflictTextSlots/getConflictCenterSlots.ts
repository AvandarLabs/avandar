import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import {
  CONFLICT_CENTER_X,
  CONFLICT_ITEM,
  createConflictNeighbor,
  getConflictNativeMarkRole,
  getConflictSlotDiagnostic,
  type ConflictFrameSnapshot,
  type ConflictThemeMetrics,
} from "../QualifyApparentConflictTextGeometry";
import {
  getConflictConnectorBounds,
  getConflictOpeningBounds,
  type ConflictStatementBands,
} from "./getConflictCenterFrameBounds";
import { getConflictMarkBounds } from "./getConflictMarkBounds";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../QualifyApparentConflict.schema";

/** Un-clamped center slots shared across opening and resolution passes. */
export type ConflictCenterBaseSlots = {
  opening: WrappedTextSlot;
  mark: SingleLineTextSlot;
  connector: WrappedTextSlot;
  qualifier: WrappedTextSlot;
};

type ConflictCenterSlotsOptions = {
  base: Readonly<ConflictCenterBaseSlots>;
  theme: ResolvedVideoTheme;
  metrics: ConflictThemeMetrics;
  timeline: readonly ConflictFrameSnapshot[];
  statements: Readonly<ConflictStatementBands>;
  dataLegacyNeighbors: readonly TextSlotIdentity[];
};

const CENTER_RELATIONS: readonly StockTextNeighbors[] = [
  { slotId: "openingLabel", below: ["mark", "connectorLabel", "qualifier"] },
  {
    slotId: "mark",
    above: ["openingLabel"],
    below: ["connectorLabel", "qualifier"],
  },
  {
    slotId: "connectorLabel",
    above: ["mark", "openingLabel"],
    below: ["qualifier"],
  },
  {
    slotId: "qualifier",
    above: ["connectorLabel", "mark", "openingLabel"],
  },
];

function _createCenteredLabelSlot(
  theme: ResolvedVideoTheme,
  field: "openingLabel" | "connectorLabel" | "qualifier",
  text: string,
  y: number,
  fontSize: FitTextSize,
  maxLines: number,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      theme,
      CONFLICT_ITEM,
      [field],
      text,
      CONFLICT_CENTER_X,
      y,
      840,
      fontSize,
      maxLines,
    ),
    anchor: "middle",
  };
}

function _createMarkBaseSlot(theme: ResolvedVideoTheme): SingleLineTextSlot {
  const markRole = getConflictNativeMarkRole(theme);
  return {
    item: CONFLICT_ITEM,
    slotId: "mark",
    fieldPath: ["mark"],
    tokenPath: "text.graphic.mark",
    text: "?",
    role: markRole,
    fontSize: markRole.fontSize,
    x: CONFLICT_CENTER_X,
    y: 270,
    width: STOCK_TEXT_CANVAS.width,
    anchor: "middle",
    policy: "single-line",
    classicValidation: { policy: "unbounded" },
    availableBounds: STOCK_TEXT_CANVAS,
  };
}

/** Creates un-clamped opening, mark, connector, and qualifier base slots. */
export function createConflictCenterBaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ConflictCenterBaseSlots {
  return {
    opening: _createCenteredLabelSlot(
      theme,
      "openingLabel",
      input.openingLabel,
      66,
      20,
      2,
    ),
    mark: _createMarkBaseSlot(theme),
    connector: _createCenteredLabelSlot(
      theme,
      "connectorLabel",
      input.connectorLabel,
      460,
      18,
      1,
    ),
    qualifier: _createCenteredLabelSlot(
      theme,
      "qualifier",
      input.qualifier,
      502,
      20,
      3,
    ),
  };
}

function _buildOpeningSlot(
  options: Readonly<ConflictCenterSlotsOptions>,
): WrappedTextSlot {
  const { base, theme, metrics, timeline, statements } = options;
  return {
    ...base.opening,
    availableBounds: getConflictOpeningBounds(
      base.opening,
      timeline,
      metrics,
      statements,
    ),
    ...getConflictSlotDiagnostic({
      theme,
      shapeNeighbor: createConflictNeighbor("context-divider", "sketch.shape"),
      motionKinds: ["reveal"],
      motionNeighbor: createConflictNeighbor(
        "context-divider.reveal",
        "motion.reveal.easing",
      ),
    }),
  };
}

function _buildMarkSlot(
  options: Readonly<ConflictCenterSlotsOptions>,
): SingleLineTextSlot {
  const { base, theme, metrics, timeline, statements, dataLegacyNeighbors } =
    options;
  const diagnostic = getConflictSlotDiagnostic({
    theme,
    shapeNeighbor: createConflictNeighbor("joining-brace", "sketch.shape"),
    motionKinds: ["reveal"],
    motionNeighbor: createConflictNeighbor(
      "context-divider.reveal",
      "motion.reveal.easing",
    ),
  });
  const legacy =
    dataLegacyNeighbors.length > 0
      ? {
          unsupportedGeometry: "legacy-neighbor" as const,
          unsupportedNeighbors: dataLegacyNeighbors,
        }
      : undefined;
  return {
    ...base.mark,
    availableBounds: getConflictMarkBounds(
      base.mark,
      timeline,
      metrics,
      statements,
    ),
    ...(diagnostic ?? legacy),
  };
}

/**
 * Bounds opening, mark, connector, and qualifier slots against the divider,
 * joining brace, moving statements, and each other.
 */
export function getConflictCenterSlots(
  options: Readonly<ConflictCenterSlotsOptions>,
): TextSlot[] {
  const { base, theme, metrics } = options;
  const bounded: TextSlot[] = [
    _buildOpeningSlot(options),
    _buildMarkSlot(options),
    {
      ...base.connector,
      availableBounds: getConflictConnectorBounds(base.connector, metrics),
      ...getConflictSlotDiagnostic({
        theme,
        shapeNeighbor: createConflictNeighbor("joining-brace", "sketch.shape"),
      }),
    },
    {
      ...base.qualifier,
      availableBounds: getConflictConnectorBounds(base.qualifier, metrics),
      ...getConflictSlotDiagnostic({
        theme,
        shapeNeighbor: createConflictNeighbor("joining-brace", "sketch.shape"),
      }),
    },
  ];
  return [...withStockTextClearance(bounded, CENTER_RELATIONS)];
}
