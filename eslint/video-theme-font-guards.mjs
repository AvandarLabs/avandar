const FONT_LITERAL_ATTRIBUTES = [
  "fontFamily",
  "fontFeatureSettings",
  "fontOpticalSizing",
  "fontSynthesis",
];

const FONT_LITERAL_MESSAGE =
  "Read font families and OpenType feature settings from the video theme and textMetrics presentation helpers, not a literal.";
const WIDTH_FORMULA_MESSAGE =
  "Measure text through src/textMetrics rather than duplicating width-estimate formulas in renderers.";

/** Import patterns banning font registry bypasses in renderers. */
export const FONT_GUARD_IMPORT_PATTERNS = [
  {
    group: [
      "@fontsource/*",
      "@fontsource-variable/*",
      "@remotion/google-fonts",
      "@remotion/google-fonts/*",
    ],
    message:
      "Load fonts through the video font registry and VideoThemeProvider rather than importing font packages in renderers.",
  },
  {
    group: ["**/*.woff", "**/*.woff2", "**/*.ttf", "**/*.otf"],
    message:
      "Register bundled fonts in videoFontRegistry.json rather than importing font binaries in renderers.",
  },
];

/** Syntax selectors banning font literals and duplicate width formulas. */
export function getFontAndWidthGuardSelectors() {
  const namesPattern = `^(${FONT_LITERAL_ATTRIBUTES.join("|")})$`;
  return [
    {
      selector: `JSXOpeningElement > JSXAttribute[name.name=/${namesPattern}/] > Literal`,
      message: FONT_LITERAL_MESSAGE,
    },
    {
      selector: `JSXOpeningElement > JSXAttribute[name.name=/${namesPattern}/] > JSXExpressionContainer > Literal`,
      message: FONT_LITERAL_MESSAGE,
    },
    {
      selector: `Property[key.name=/${namesPattern}/] > Literal.value`,
      message: FONT_LITERAL_MESSAGE,
    },
    {
      selector:
        "BinaryExpression[operator='*']:matches([left.type='Literal'][left.value=0.601], [right.type='Literal'][right.value=0.601])",
      message: WIDTH_FORMULA_MESSAGE,
    },
    {
      selector:
        ":matches(FunctionDeclaration, VariableDeclarator)[id.name=/^(?:(?:approx|estimate|guess|rough)[A-Z]\\w*Width|charWidth|measureApproxWidth)$/]",
      message: WIDTH_FORMULA_MESSAGE,
    },
  ];
}
