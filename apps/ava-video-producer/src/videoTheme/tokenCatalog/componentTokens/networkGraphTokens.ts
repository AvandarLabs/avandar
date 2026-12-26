import { ComponentTokenDefinitions } from "./ComponentTokenDefinitions";
/** Tokens of the network graph. */
export const NETWORK_GRAPH_TOKENS = {
  /** Theme value for highlight edge alpha. */
  highlightEdgeAlpha: ComponentTokenDefinitions.makeAlphaToken({
    label: "Highlighted edge opacity",
    description:
      "Opacity of the first edges of a network graph, drawn in the accent.",
  }),
  /** Theme value for edge alpha. */
  edgeAlpha: ComponentTokenDefinitions.makeAlphaToken({
    label: "Network edge opacity",
    description: "Opacity of the remaining edges of a network graph.",
  }),
  /** Theme value for hub pulse period. */
  hubPulsePeriod: ComponentTokenDefinitions.makeDurationToken({
    label: "Hub pulse period",
    description: "Frames for one breath of the hub node.",
  }),
  /** Theme value for hub pulse floor. */
  hubPulseFloor: ComponentTokenDefinitions.makeAlphaToken({
    label: "Hub pulse floor",
    description: "The hub's lowest activity while it breathes.",
  }),
  /** Theme value for hub pulse swing. */
  hubPulseSwing: ComponentTokenDefinitions.makeAlphaToken({
    label: "Hub pulse swing",
    description: "How far the hub's activity rises above its floor.",
  }),
  /** Theme value for node pulse period. */
  nodePulsePeriod: ComponentTokenDefinitions.makeDurationToken({
    label: "Outer node pulse period",
    description: "Frames for one breath of an outer node.",
  }),
  /** Theme value for node pulse swing. */
  nodePulseSwing: ComponentTokenDefinitions.makeAlphaToken({
    label: "Outer node pulse swing",
    description:
      "How high an outer node's activity rises at the top of a breath.",
  }),
} as const;
