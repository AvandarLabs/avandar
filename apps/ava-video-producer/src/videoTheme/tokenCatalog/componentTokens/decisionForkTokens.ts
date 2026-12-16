import { ComponentTokenDefinitions } from "./ComponentTokenDefinitions";
/** Tokens of the decision fork. */
export const DECISION_FORK_TOKENS = {
  /** Theme value for selected width. */
  selectedWidth: ComponentTokenDefinitions.makeStrokeToken({
    label: "Chosen path width",
    description: "Width of the accent path along the chosen branch.",
  }),
  /** Theme value for condition radius. */
  conditionRadius: ComponentTokenDefinitions.makeLengthToken({
    label: "Condition box radius",
    description: "Corner radius of a branch's condition box.",
  }),
  /** Theme value for condition stroke width. */
  conditionStrokeWidth: ComponentTokenDefinitions.makeStrokeToken({
    label: "Condition outline width",
    description: "Width of the accent outline on the chosen condition.",
  }),
  /** Theme value for outcome radius. */
  outcomeRadius: ComponentTokenDefinitions.makeLengthToken({
    label: "Outcome box radius",
    description: "Corner radius of a branch's outcome box.",
  }),
  /** Theme value for outcome stroke width. */
  outcomeStrokeWidth: ComponentTokenDefinitions.makeStrokeToken({
    label: "Outcome outline width",
    description: "Width of an outcome box's outline.",
  }),
  /** Theme value for gate width. */
  gateWidth: ComponentTokenDefinitions.makeStrokeToken({
    label: "Gate width",
    description: "Width of the cross that closes an untaken branch.",
  }),
  /** Theme value for gate spread. */
  gateSpread: ComponentTokenDefinitions.makeLengthToken({
    label: "Gate spread",
    description: "Half the width of the cross that closes an untaken branch.",
  }),
  /** Theme value for marker radius. */
  markerRadius: ComponentTokenDefinitions.makeLengthToken({
    label: "Marker halo radius",
    description: "Radius of the halo around the scenario marker.",
  }),
  /** Theme value for marker alpha. */
  markerAlpha: ComponentTokenDefinitions.makeAlphaToken({
    label: "Marker halo opacity",
    description: "Opacity of the halo around the scenario marker.",
  }),
  /** Theme value for marker core radius. */
  markerCoreRadius: ComponentTokenDefinitions.makeLengthToken({
    label: "Marker radius",
    description: "Radius of the scenario marker.",
  }),
  /** Theme value for line gap. */
  lineGap: ComponentTokenDefinitions.makeLengthToken({
    label: "Label line gap",
    description: "Space added between wrapped lines of a decision label.",
  }),
} as const;
