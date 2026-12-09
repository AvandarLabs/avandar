import { ComponentTokenDefinitions } from "./ComponentTokenDefinitions";
/** Tokens of the source merge. */
export const SOURCE_MERGE_TOKENS = {
  /** Theme value for edge alpha. */
  edgeAlpha: ComponentTokenDefinitions.makeAlphaToken({
    label: "Source edge opacity",
    description: "Opacity of an edge from a source to the merge.",
  }),
  /** Theme value for chip radius. */
  chipRadius: ComponentTokenDefinitions.makeLengthToken({
    label: "Source chip radius",
    description: "Corner radius of a source's kind chip.",
  }),
  /** Theme value for chip fill alpha. */
  chipFillAlpha: ComponentTokenDefinitions.makeAlphaToken({
    label: "Source chip fill",
    description: "Opacity of a source chip's tint.",
  }),
  /** Theme value for chip stroke alpha. */
  chipStrokeAlpha: ComponentTokenDefinitions.makeAlphaToken({
    label: "Source chip outline",
    description: "Opacity of a source chip's outline.",
  }),
  /** Theme value for chip stroke width. */
  chipStrokeWidth: ComponentTokenDefinitions.makeStrokeToken({
    label: "Source chip outline width",
    description: "Width of a source chip's outline.",
  }),
  /** Theme value for out edge alpha. */
  outEdgeAlpha: ComponentTokenDefinitions.makeAlphaToken({
    label: "Output edge opacity",
    description: "Opacity of the edge from the merge to the destination.",
  }),
  /** Theme value for out edge width. */
  outEdgeWidth: ComponentTokenDefinitions.makeStrokeToken({
    label: "Output edge width",
    description: "Width of the edge from the merge to the destination.",
  }),
  /** Theme value for out packet period. */
  outPacketPeriod: ComponentTokenDefinitions.makeDurationToken({
    label: "Output packet period",
    description:
      "Frames for a packet to cross from the merge to the destination.",
  }),
  /** Theme value for merge radius. */
  mergeRadius: ComponentTokenDefinitions.makeLengthToken({
    label: "Merge node radius",
    description: "Radius of the merge node.",
  }),
  /** Theme value for merge stroke alpha. */
  mergeStrokeAlpha: ComponentTokenDefinitions.makeAlphaToken({
    label: "Merge node rim opacity",
    description: "Opacity of the merge node's accent rim.",
  }),
  /** Theme value for merge stroke width. */
  mergeStrokeWidth: ComponentTokenDefinitions.makeStrokeToken({
    label: "Merge node rim width",
    description: "Width of the merge node's accent rim.",
  }),
  /** Theme value for glyph width. */
  glyphWidth: ComponentTokenDefinitions.makeStrokeToken({
    label: "Merge glyph width",
    description: "Stroke width of the merge glyph.",
  }),
  /** Theme value for bar height. */
  barHeight: ComponentTokenDefinitions.makeLengthToken({
    label: "Destination bar height",
    description: "Thickness of the accent bar on the destination panel.",
  }),
  /** Theme value for bar alpha. */
  barAlpha: ComponentTokenDefinitions.makeAlphaToken({
    label: "Destination bar opacity",
    description: "Opacity of the accent bar on the destination panel.",
  }),
  /** Theme value for slot radius. */
  slotRadius: ComponentTokenDefinitions.makeLengthToken({
    label: "Destination slot radius",
    description: "Corner radius of a slot on the destination panel.",
  }),
  /** Theme value for slot fill alpha. */
  slotFillAlpha: ComponentTokenDefinitions.makeAlphaToken({
    label: "Destination slot fill",
    description: "Opacity of a destination slot's tint.",
  }),
  /** Theme value for slot stroke alpha. */
  slotStrokeAlpha: ComponentTokenDefinitions.makeAlphaToken({
    label: "Destination slot line opacity",
    description: "Opacity of the line inside a destination slot.",
  }),
  /** Theme value for slot stroke width. */
  slotStrokeWidth: ComponentTokenDefinitions.makeStrokeToken({
    label: "Destination slot line width",
    description: "Width of the line inside a destination slot.",
  }),
} as const;
