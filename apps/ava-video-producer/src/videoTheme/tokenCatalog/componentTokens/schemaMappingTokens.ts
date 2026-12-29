import { ComponentTokenDefinitions } from "./ComponentTokenDefinitions";
/** Tokens of the schema mapping. */
export const SCHEMA_MAPPING_TOKENS = {
  /** Theme value for field radius. */
  fieldRadius: ComponentTokenDefinitions.makeLengthToken({
    label: "Field row radius",
    description: "Corner radius of a field row.",
  }),
  /** Theme value for divider width. */
  dividerWidth: ComponentTokenDefinitions.makeStrokeToken({
    label: "Panel divider width",
    description: "Width of the line under a panel title.",
  }),
  /** Theme value for dot radius. */
  dotRadius: ComponentTokenDefinitions.makeLengthToken({
    label: "Field port radius",
    description: "Radius of the dot where a mapping leaves or enters a field.",
  }),
  /** Theme value for edge alpha. */
  edgeAlpha: ComponentTokenDefinitions.makeAlphaToken({
    label: "Mapping opacity",
    description: "Opacity of a mapping line between two fields.",
  }),
  /** Theme value for ring radius. */
  ringRadius: ComponentTokenDefinitions.makeLengthToken({
    label: "Match ring radius",
    description: "Radius of the ring that confirms a mapping.",
  }),
  /** Theme value for ring alpha. */
  ringAlpha: ComponentTokenDefinitions.makeAlphaToken({
    label: "Match ring opacity",
    description: "Opacity of the confirming ring's outline.",
  }),
  /** Theme value for ring stroke width. */
  ringStrokeWidth: ComponentTokenDefinitions.makeStrokeToken({
    label: "Match ring width",
    description: "Width of the confirming ring's outline.",
  }),
  /** Theme value for check size. */
  checkSize: ComponentTokenDefinitions.makeLengthToken({
    label: "Match check size",
    description: "Size of the check inside the confirming ring.",
  }),
} as const;
