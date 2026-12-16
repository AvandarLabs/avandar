import { TokenDefinitions } from "../TokenDefinitions";

function _color({
  label,
  description,
}: Readonly<{
  label: string;
  description: string;
}>) {
  return TokenDefinitions.token({ kind: "color", label, description });
}
function _sceneColor({
  label,
  description,
}: Readonly<{
  label: string;
  description: string;
}>) {
  return TokenDefinitions.token({
    kind: "color",
    surface: "stage",
    label,
    description,
  });
}
function _categorical(index: number) {
  return TokenDefinitions.token({
    kind: "color",
    label: `Category ${index}`,
    description: `The colour of category ${index} in a key or series, so a category keeps one colour across a graphic.`,
  });
}
const SCENE_COLOR_TOKENS = {
  background: _sceneColor({
    label: "Scene background",
    description:
      "The app background inside a scene: windows, panels, and the media frame.",
  }),
  foreground: _sceneColor({
    label: "Scene text",
    description: "Primary text and marks in a scene.",
  }),
  card: _sceneColor({
    label: "Scene card",
    description: "Fill of cards and nodes in a scene.",
  }),
  muted: _sceneColor({
    label: "Scene muted fill",
    description: "Quiet fills in a scene, such as tracks behind bars.",
  }),
  mutedForeground: _sceneColor({
    label: "Scene muted text",
    description:
      "Secondary text in a scene: details, units, and captions under values.",
  }),
  border: _sceneColor({
    label: "Scene border",
    description: "Borders and dividers in a scene.",
  }),
  brand: _sceneColor({
    label: "Scene accent",
    description:
      "The one accent of a scene: the mark, the leading bar, the active edge.",
  }),
  brandSoft: _sceneColor({
    label: "Scene soft accent",
    description:
      "A dark tint of the scene accent for rings and quiet highlights.",
  }),
  brandStrong: _sceneColor({
    label: "Scene strong accent",
    description:
      "A light tint of the scene accent for highlights on the accent.",
  }),
  ground: _sceneColor({
    label: "Scene ground",
    description: "The dark field a scene film opens, closes, and loops on.",
  }),
  shadow: TokenDefinitions.token({
    kind: "color",
    surface: "stage",
    isOptional: true,
    label: "Scene shadow",
    description:
      "The colour of a cast shadow, for example under a tilted window. Unset, the shadow is the scene background at 60%.",
  }),
} as const;
/** Semantic colour roles: the ground, surfaces, text, and accents. */
export const COLOR_TOKENS = {
  /** Theme value for ground. */
  ground: _color({
    label: "Ground",
    description:
      "The stage colour behind everything. Its luminance decides whether colour pairs use their on-dark or on-light value.",
  }),
  /** Theme value for ground fill. */
  groundFill: TokenDefinitions.token({
    kind: "fill",
    label: "Ground fill",
    description:
      "How the ground is painted: the ground colour, or the theme's ground gradient.",
  }),
  /** Theme value for surface. */
  surface: _color({
    label: "Surface",
    description: "Fill of panels, nodes, and cards that sit on the ground.",
  }),
  /** Theme value for elevated. */
  elevated: _color({
    label: "Elevated surface",
    description:
      "Fill of a surface stacked on another surface, such as a card inside a panel.",
  }),
  /** Theme value for line. */
  line: _color({
    label: "Line",
    description: "Edges, outlines, guides, and dividers.",
  }),
  /** Theme value for text. */
  text: _color({
    label: "Text",
    description: "Primary text and labels.",
  }),
  /** Theme value for text muted. */
  textMuted: _color({
    label: "Muted text",
    description: "Secondary text: eyebrows, captions, and details.",
  }),
  /** Theme value for inactive. */
  inactive: _color({
    label: "Inactive",
    description:
      "Shapes that are present but not part of the current point, such as off-route nodes and closed gates.",
  }),
  /** Theme value for accent. */
  accent: _color({
    label: "Accent",
    description: "The path, packet, or object a motion is about.",
  }),
  /** Theme value for accent alt. */
  accentAlt: _color({
    label: "Second accent",
    description: "A companion colour that alternates with the accent.",
  }),
  /** Theme value for highlight. */
  highlight: _color({
    label: "Highlight",
    description: "A warm colour for one point of attention.",
  }),
  /** Theme value for scrim. */
  scrim: _color({
    label: "Scrim",
    description: "The dimming layer around a spotlight.",
  }),
  /** Theme value for product backdrop. */
  productBackdrop: _color({
    label: "Product backdrop",
    description:
      "The backdrop around a reenactment. The product UI itself keeps the product theme.",
  }),
  /** Theme value for shadow color. */
  shadowColor: _color({
    label: "Shadow colour",
    description: "The colour of drop shadows.",
  }),
  /** Theme value for positive. */
  positive: _color({
    label: "Positive",
    description:
      "A settled, included, or confirmed state, and the default colour of person and object glyphs.",
  }),
  /** Theme value for categorical. */
  categorical: {
    1: _categorical(1),
    2: _categorical(2),
    3: _categorical(3),
    4: _categorical(4),
    5: _categorical(5),
    6: _categorical(6),
    7: _categorical(7),
    8: _categorical(8),
    9: _categorical(9),
  },
  /** Theme value for on accent. */
  onAccent: TokenDefinitions.token({
    kind: "color",
    contrastWith: "color.accent",
    contrastThreshold: 0.179,
    label: "Text on accent",
    description:
      "Labels drawn on an accent fill: the on-dark value on a dark accent, the on-light value on a light one.",
  }),
  /**
   * The palette of storyboard scenes, the title card, the app chrome, and the
   * fixed compositions. `VideoThemeProvider` emits each one under the CSS name
   * scenes read, such as `--brand` for `brand` and `--muted-foreground` for
   * `mutedForeground`, so a storyboard theme can still override it per film or
   * per shot.
   */
  scene: SCENE_COLOR_TOKENS,
} as const;
