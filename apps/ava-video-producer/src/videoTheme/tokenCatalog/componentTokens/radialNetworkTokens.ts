import { ComponentTokenDefinitions } from "./ComponentTokenDefinitions";
/** Tokens of the radial network. */
export const RADIAL_NETWORK_TOKENS = {
  /** Theme value for spoke alpha. */
  spokeAlpha: ComponentTokenDefinitions.makeAlphaToken({
    label: "Spoke opacity",
    description: "Opacity of the spokes from the hub to each node.",
  }),
  /** Theme value for spoke pulse period. */
  spokePulsePeriod: ComponentTokenDefinitions.makeDurationToken({
    label: "Spoke node pulse period",
    description: "Frames for one breath of a spoke node.",
  }),
  /** Theme value for spoke pulse swing. */
  spokePulseSwing: ComponentTokenDefinitions.makeAlphaToken({
    label: "Spoke node pulse swing",
    description:
      "How high a spoke node's activity rises at the top of a breath.",
  }),
  /** Theme value for hub radius. */
  hubRadius: ComponentTokenDefinitions.makeLengthToken({
    label: "Hub radius",
    description: "Radius of the hub disc at the centre of a radial network.",
  }),
  /** Theme value for hub stroke alpha. */
  hubStrokeAlpha: ComponentTokenDefinitions.makeAlphaToken({
    label: "Hub rim opacity",
    description: "Opacity of the hub's accent rim.",
  }),
  /** Theme value for hub stroke width. */
  hubStrokeWidth: ComponentTokenDefinitions.makeStrokeToken({
    label: "Hub rim width",
    description: "Width of the hub's accent rim.",
  }),
  /** Theme value for hub glow radius. */
  hubGlowRadius: ComponentTokenDefinitions.makeLengthToken({
    label: "Hub glow radius",
    description: "Radius of the soft glow inside the hub.",
  }),
  /** Theme value for hub glow alpha. */
  hubGlowAlpha: ComponentTokenDefinitions.makeAlphaToken({
    label: "Hub glow opacity",
    description: "Opacity of the soft glow inside the hub.",
  }),
  /** Theme value for hub label offset. */
  hubLabelOffset: ComponentTokenDefinitions.makeOffsetToken({
    label: "Hub label offset",
    description: "Vertical distance from the hub centre to its label baseline.",
  }),
  /** Theme value for hub detail offset. */
  hubDetailOffset: ComponentTokenDefinitions.makeOffsetToken({
    label: "Hub detail offset",
    description:
      "Vertical distance from the hub centre to its detail baseline.",
  }),
} as const;
