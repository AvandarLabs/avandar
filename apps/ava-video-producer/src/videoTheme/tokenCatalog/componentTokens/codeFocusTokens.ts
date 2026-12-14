import { ComponentTokenDefinitions } from "./ComponentTokenDefinitions";
/** Tokens of the code focus. */
export const CODE_FOCUS_TOKENS = {
  /** Theme value for highlight radius. */
  highlightRadius: ComponentTokenDefinitions.makeLengthToken({
    label: "Line highlight radius",
    description: "Corner radius of the highlight behind the focused line.",
  }),
  /** Theme value for highlight alpha. */
  highlightAlpha: ComponentTokenDefinitions.makeAlphaToken({
    label: "Line highlight opacity",
    description: "Opacity of the highlight behind the focused line.",
  }),
  /** Theme value for marker width. */
  markerWidth: ComponentTokenDefinitions.makeLengthToken({
    label: "Line marker width",
    description: "Width of the accent bar beside the focused line.",
  }),
  /** Theme value for divider width. */
  dividerWidth: ComponentTokenDefinitions.makeStrokeToken({
    label: "Footer divider width",
    description: "Width of the line above the window's footer.",
  }),
  /** Theme value for footer dot radius. */
  footerDotRadius: ComponentTokenDefinitions.makeLengthToken({
    label: "Footer dot radius",
    description: "Radius of the accent dot in the footer.",
  }),
} as const;
