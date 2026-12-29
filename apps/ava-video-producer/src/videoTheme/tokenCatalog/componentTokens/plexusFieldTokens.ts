import { ComponentTokenDefinitions } from "./ComponentTokenDefinitions";
/** Tokens of the plexus field. */
export const PLEXUS_FIELD_TOKENS = {
  /** Theme value for link distance. */
  linkDistance: ComponentTokenDefinitions.makeLengthToken({
    label: "Link distance",
    description: "Particles closer than this are joined by a line.",
  }),
  /** Theme value for link alpha. */
  linkAlpha: ComponentTokenDefinitions.makeAlphaToken({
    label: "Link opacity",
    description:
      "Opacity of a link between touching particles; it fades out with distance.",
  }),
  /** Theme value for link width. */
  linkWidth: ComponentTokenDefinitions.makeStrokeToken({
    label: "Link width",
    description: "Width of a link between particles.",
  }),
} as const;
