import { ComponentTokenDefinitions } from "./ComponentTokenDefinitions";
/** Tokens of the data pipeline. */
export const DATA_PIPELINE_TOKENS = {
  /** Theme value for active tint alpha. */
  activeTintAlpha: ComponentTokenDefinitions.makeAlphaToken({
    label: "Active stage tint",
    description: "Opacity of the accent tint on a completed stage.",
  }),
  /** Theme value for active stroke alpha. */
  activeStrokeAlpha: ComponentTokenDefinitions.makeAlphaToken({
    label: "Active stage outline",
    description: "Opacity of the accent outline on a completed stage.",
  }),
  /** Theme value for active stroke width. */
  activeStrokeWidth: ComponentTokenDefinitions.makeStrokeToken({
    label: "Active stage outline width",
    description: "Width of the accent outline on a completed stage.",
  }),
  /** Theme value for icon radius. */
  iconRadius: ComponentTokenDefinitions.makeLengthToken({
    label: "Stage icon radius",
    description: "Radius of the disc behind a stage's check.",
  }),
  /** Theme value for icon fill alpha. */
  iconFillAlpha: ComponentTokenDefinitions.makeAlphaToken({
    label: "Stage icon fill",
    description: "Opacity of the disc behind a stage's check.",
  }),
  /** Theme value for icon stroke alpha. */
  iconStrokeAlpha: ComponentTokenDefinitions.makeAlphaToken({
    label: "Stage icon rim",
    description: "Opacity of the rim of the disc behind a stage's check.",
  }),
  /** Theme value for icon stroke width. */
  iconStrokeWidth: ComponentTokenDefinitions.makeStrokeToken({
    label: "Stage icon rim width",
    description: "Width of the rim of the disc behind a stage's check.",
  }),
  /** Theme value for check size. */
  checkSize: ComponentTokenDefinitions.makeLengthToken({
    label: "Stage check size",
    description: "Size of the check on a completed stage.",
  }),
  /** Theme value for dot radius. */
  dotRadius: ComponentTokenDefinitions.makeLengthToken({
    label: "Stage dot radius",
    description: "Radius of the dot on a stage that has not finished.",
  }),
  /** Theme value for track height. */
  trackHeight: ComponentTokenDefinitions.makeLengthToken({
    label: "Progress track height",
    description: "Thickness of the pipeline's progress track.",
  }),
  /** Theme value for packet period. */
  packetPeriod: ComponentTokenDefinitions.makeDurationToken({
    label: "Pipeline packet period",
    description: "Frames for a packet to cross between two stages.",
  }),
} as const;
