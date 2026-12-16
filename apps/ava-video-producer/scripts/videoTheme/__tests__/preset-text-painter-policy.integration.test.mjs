import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { RuleTester } from "oxlint/plugins-dev";
import videoThemeRestrictionsPlugin from "../../../../../eslint/video-theme-restrictions.js";

RuleTester.describe = describe;
RuleTester.it = it;

function _buildAppFilePath(appRelativeFile) {
  return fileURLToPath(new URL(`../../../${appRelativeFile}`, import.meta.url));
}

const PRESET_FILENAME = _buildAppFilePath(
  "src/stock/presets/PainterPolicyFixture/FixtureLabel.tsx",
);
const PRESET_TEST_FILENAME = _buildAppFilePath(
  "src/stock/presets/PainterPolicyFixture/FixtureLabel.test.tsx",
);
const PRIMITIVE_FILENAME = _buildAppFilePath(
  "src/stock/primitives/FitText/FitText.tsx",
);
const PAINTER_IMPORT =
  'import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";';
const tester = new RuleTester();

tester.run(
  "video-theme/no-preset-painter-imports",
  videoThemeRestrictionsPlugin.rules["no-preset-painter-imports"],
  {
    valid: [
      {
        filename: PRESET_FILENAME,
        name: "a preset may import the painter that takes a measured layout",
        code: 'import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";',
      },
      {
        filename: PRESET_FILENAME,
        name: "a preset in a folder off the list may import a painter that takes a layout, with its extension",
        code: 'import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText.tsx";',
      },
      {
        filename: PRESET_TEST_FILENAME,
        name: "a preset test may import a profile painter",
        code: PAINTER_IMPORT,
      },
      {
        filename: PRIMITIVE_FILENAME,
        name: "the primitive that owns the dispatch may import its painters",
        code: PAINTER_IMPORT,
      },
    ],
    invalid: [
      {
        filename: PRESET_FILENAME,
        name: "each of the five profile painters is refused in a preset",
        code: `
        ${PAINTER_IMPORT}
        import { GenericFitText } from "../../primitives/FitText/GenericFitText";
        import { ClassicLiteralDataText } from "../../primitives/LiteralDataText/ClassicLiteralDataText";
        import { GenericLiteralDataText } from "../../primitives/LiteralDataText/GenericLiteralDataText";
        import { GenericText } from "../../graphics-common/GenericText";
      `,
        errors: 5,
      },
      {
        filename: PRESET_FILENAME,
        name: "the extension form of a profile painter path is refused too",
        code: 'import { ClassicFitText } from "../../primitives/FitText/ClassicFitText.tsx";',
        errors: 1,
      },
    ],
  },
);

tester.run(
  "video-theme/no-preset-profile-branches",
  videoThemeRestrictionsPlugin.rules["no-preset-profile-branches"],
  {
    valid: [
      {
        filename: PRESET_FILENAME,
        name: "a preset may compare another field with the same words",
        code: 'const isClassic = themeId === "classic";',
      },
      {
        filename: PRESET_FILENAME,
        name: "a preset may compare a source that is not a font's",
        code: 'const isLive = input.source === "live";',
      },
      {
        filename: PRESET_TEST_FILENAME,
        name: "a preset test may assert the profile of a layout",
        code: 'assert.ok(fitted.profile === "generic");',
      },
      {
        filename: PRIMITIVE_FILENAME,
        name: "the primitive that owns the dispatch may read the profile",
        code: 'const isCurated = fitted.profile === "generic";',
      },
    ],
    invalid: [
      {
        filename: PRESET_FILENAME,
        name: "equality, inequality, optional and nested profile reads are refused in a preset",
        code: `
        const isClassic = fitted.profile === "classic";
        const isCurated = fitted?.profile === "generic";
        const isOther = resolved.value.profile !== "generic";
      `,
        errors: 3,
      },
      {
        filename: PRESET_FILENAME,
        name: "asking the registry whether a font is curated is refused in a preset",
        code: `
        const isCurated = VIDEO_FONT_REGISTRY[role.fontId].source === "curated";
        const isClassic = VIDEO_FONT_REGISTRY[fontId]?.source !== "curated";
      `,
        errors: 2,
      },
    ],
  },
);
