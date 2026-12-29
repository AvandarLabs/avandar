import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  makeClassicTheme,
  makePresetStage,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { SchemaPlanLocalExecution } from "../SchemaPlanLocalExecution";
import { inputSchema, type Input } from "../SchemaPlanLocalExecution.schema";
import { drawPlan, PLAN_INPUTS } from "./planStage";

/** Small captions with letters and lines as far apart as a theme sets them. */
const WIDEST = ["classic", "figtree-studio", "inter-studio"].map((themeId) => {
  const smallCaption = { letterSpacing: 0.4, lineHeight: 3.5 };
  return {
    name: `widest-small-caption-${themeId}`,
    themeId,
    patches: [
      {
        fontSizes: { xs: "96px" },
        other: { video: { semantic: { text: { graphic: { smallCaption } } } } },
      },
    ],
  };
});

const { draw, getTheme } = makePresetStage<Input>({
  presetId: "schema-plan-local-execution",
  Preset: SchemaPlanLocalExecution,
  inputSchema,
  themes: [
    ...WIDEST,
    makeClassicTheme({
      name: "own-small-caption",
      semantic: {
        text: {
          graphic: {
            smallCaption: {
              family: "$atomic.fontFamily.courier",
              size: "$fontSizes.3xs",
              weight: "$atomic.fontWeight.bold",
            },
          },
        },
      },
    }),
  ],
});

/** The sign before the category, and the category that ends the frame. */
const SIGN = /<text([^>]*)>(?:<tspan[^>]*>)?=</;
const CATEGORY = /<text([^>]*data-literal-value="North"[^>]*)>(?!.*<text)/s;

/** The attributes of the text that a pattern finds in a frame. */
function _getTextAttributes({
  markup,
  pattern,
}: Readonly<{ markup: string; pattern: RegExp }>): Record<string, string> {
  const text = markup.match(pattern);
  assert.ok(text, `No text like ${pattern}`);
  return Object.fromEntries(
    [...text[1].matchAll(/([\w-]+)="([^"]*)"/g)].map(([, name, value]) => {
      return [name, value.replaceAll("&#x27;", "'")];
    }),
  );
}

test("the sign before the category has the type of the theme's small caption", () => {
  const themeName = "own-small-caption";
  const { smallCaption } = getTheme(themeName).semantic.text.graphic;
  const sign = _getTextAttributes({
    markup: draw({ frame: 150, input: PLAN_INPUTS.default, themeName }),
    pattern: SIGN,
  });
  assert.deepEqual(
    [sign["font-family"], sign["font-size"], sign["font-weight"]],
    [
      smallCaption.fontFamily,
      String(smallCaption.fontSize),
      String(smallCaption.fontWeight),
    ],
  );
});

test("the widest small caption leaves the sign before the category", () => {
  WIDEST.forEach(({ name: themeName }) => {
    const markup = draw({ frame: 150, input: PLAN_INPUTS.default, themeName });
    const words = getWordsFromMarkup(markup);
    const signIndex = words.findIndex(propEq("label", "="));
    const [sign, category] = words.slice(signIndex, signIndex + 2);
    assert.equal(category.label, PLAN_INPUTS.default.request.selectedCategory);
    assert.ok(sign.right <= category.left, themeName);
  });
});

test("the sign has the color of the category beside it on every card", () => {
  INK_THEMES.forEach((themeName) => {
    const markup = drawPlan({ frame: 150, themeName });
    assert.equal(
      _getTextAttributes({ markup, pattern: SIGN }).fill,
      _getTextAttributes({ markup, pattern: CATEGORY }).fill,
      themeName,
    );
  });
});

test("the sign has the numerals of the category in a theme that aligns them", () => {
  const markup = drawPlan({ frame: 150, themeName: "inter-studio" });
  [SIGN, CATEGORY].forEach((pattern) => {
    const { style } = _getTextAttributes({ markup, pattern });
    assert.match(style, /font-variant-numeric:tabular-nums/, String(pattern));
  });
});
