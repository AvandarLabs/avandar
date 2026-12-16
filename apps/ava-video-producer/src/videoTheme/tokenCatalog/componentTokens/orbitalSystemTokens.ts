import { ComponentTokenDefinitions } from "./ComponentTokenDefinitions";
/** Tokens of the orbital system. */
export const ORBITAL_SYSTEM_TOKENS = {
  /** Theme value for orbit alpha. */
  orbitAlpha: ComponentTokenDefinitions.makeAlphaToken({
    label: "Orbit opacity",
    description: "Opacity of an orbit's path.",
  }),
  /** Theme value for orbit width. */
  orbitWidth: ComponentTokenDefinitions.makeStrokeToken({
    label: "Orbit width",
    description: "Width of an orbit's path.",
  }),
  /** Theme value for body radius. */
  bodyRadius: ComponentTokenDefinitions.makeLengthToken({
    label: "Body radius",
    description: "Radius of an orbiting body's shell.",
  }),
  /** Theme value for body core radius. */
  bodyCoreRadius: ComponentTokenDefinitions.makeLengthToken({
    label: "Body core radius",
    description: "Radius of the dot inside an orbiting body.",
  }),
  /** Theme value for body alpha. */
  bodyAlpha: ComponentTokenDefinitions.makeAlphaToken({
    label: "Body rim opacity",
    description: "Opacity of an orbiting body's rim.",
  }),
  /** Theme value for body stroke width. */
  bodyStrokeWidth: ComponentTokenDefinitions.makeStrokeToken({
    label: "Body rim width",
    description: "Width of an orbiting body's rim.",
  }),
  /** Theme value for body label offset. */
  bodyLabelOffset: ComponentTokenDefinitions.makeLengthToken({
    label: "Body label offset",
    description: "Distance from a body's centre up to its label baseline.",
  }),
  /** Theme value for core radius. */
  coreRadius: ComponentTokenDefinitions.makeLengthToken({
    label: "Core radius",
    description: "Radius of the central core.",
  }),
  /** Theme value for core stroke alpha. */
  coreStrokeAlpha: ComponentTokenDefinitions.makeAlphaToken({
    label: "Core rim opacity",
    description: "Opacity of the central core's accent rim.",
  }),
  /** Theme value for core stroke width. */
  coreStrokeWidth: ComponentTokenDefinitions.makeStrokeToken({
    label: "Core rim width",
    description: "Width of the central core's accent rim.",
  }),
  /** Theme value for pulse period. */
  pulsePeriod: ComponentTokenDefinitions.makeDurationToken({
    label: "Core pulse period",
    description: "Frames for one breath of the glow around the core.",
  }),
  /** Theme value for pulse radius. */
  pulseRadius: ComponentTokenDefinitions.makeLengthToken({
    label: "Core pulse radius",
    description: "Radius of the glow around the core at rest.",
  }),
  /** Theme value for pulse swing. */
  pulseSwing: ComponentTokenDefinitions.makeLengthToken({
    label: "Core pulse swing",
    description:
      "How far the glow around the core grows at the top of a breath.",
  }),
  /** Theme value for pulse alpha. */
  pulseAlpha: ComponentTokenDefinitions.makeAlphaToken({
    label: "Core pulse opacity",
    description: "Opacity of the glow around the core.",
  }),
  /** Theme value for pulse stroke alpha. */
  pulseStrokeAlpha: ComponentTokenDefinitions.makeAlphaToken({
    label: "Core pulse rim opacity",
    description: "Opacity of the glow's rim.",
  }),
  /** Theme value for pulse stroke width. */
  pulseStrokeWidth: ComponentTokenDefinitions.makeStrokeToken({
    label: "Core pulse rim width",
    description: "Width of the glow's rim.",
  }),
} as const;
