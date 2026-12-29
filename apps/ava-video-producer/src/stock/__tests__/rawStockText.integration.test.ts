/** Raw stock labels share geometry and preserve classic markup. */
import assert from "node:assert/strict";
import test from "node:test";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getTextRunFromText } from "../../textMetrics/getTextRunFromText";
import { getTextStyleFromTypeStyle } from "../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { Text } from "../graphics-common/Text";
import { FitText } from "../primitives/FitText/FitText";
import type { TextTransform } from "../../textMetrics/textMetrics.types";

function _source(transform: TextTransform = "none") {
  return getScopedVideoThemeSource({
    outer: DEFAULT_VIDEO_THEME_SOURCE,
    inner: {
      patches: [
        {
          other: {
            video: {
              atomic: {
                fontFamily: { primary: "figtreeStudio", code: "jetbrainsMono" },
                fontWeight: { custom: 700 },
              },
              semantic: {
                text: {
                  graphic: {
                    body: {
                      family: "$atomic.fontFamily.primary",
                      weight: "$atomic.fontWeight.custom",
                      transform,
                    },
                    code: { family: "$atomic.fontFamily.code" },
                    data: { family: "$atomic.fontFamily.primary", transform },
                  },
                },
              },
            },
          },
        },
      ],
    },
  });
}
function _render({
  children,
  options = {},
  transform = "none",
}: Readonly<{
  children: ReactNode;
  options?: {
    fittedSize?: number;
    size?: string;
    mono?: boolean;
    anchor?: "start" | "middle" | "end";
  };
  transform?: TextTransform;
}>) {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source: _source(transform),
      element: "none",
      children: createElement(Text, { x: 123, y: 77, ...options, children }),
    }),
  );
}
function _run({
  text,
  fontSize,
  mono = false,
  transform = "none",
}: Readonly<{
  text: string;
  fontSize: number;
  mono?: boolean;
  transform?: TextTransform;
}>) {
  const roles = makeResolvedVideoThemeFromSource(_source(transform)).semantic
    .text.graphic;
  const result = getTextStyleFromTypeStyle({
    role: {
      ...roles.body,
      ...(mono
        ? { fontId: roles.code.fontId, fontFamily: roles.code.fontFamily }
        : {}),
    },
    sizePx: fontSize,
    defaultLineHeight: 1,
  });
  assert.ok(result.ok && result.value.profile === "generic");
  const run = getTextRunFromText({ text, style: result.value });
  assert.ok(run.ok);
  return run.value;
}

[22, 26, 33].forEach((fontSize) => {
  (["start", "middle", "end"] as const).forEach((anchor) => {
    test(`raw ${fontSize}px ${anchor} paints measured source spans at the authored baseline`, () => {
      const run = _run({ text: "Ag↦", fontSize });
      const shift =
        anchor === "middle"
          ? run.advance / 2
          : anchor === "end"
            ? run.advance
            : 0;
      const markup = _render({
        children: "Ag↦",
        options: { fittedSize: fontSize, anchor },
      });
      assert.match(markup, /aria-label="Ag↦"/);
      assert.match(markup, new RegExp(`font-size:${fontSize}px`));
      assert.match(
        markup,
        new RegExp(
          `<tspan x="${123 - shift}" y="77" font-family="&#x27;Avandar Grove&#x27;" font-weight="700" letter-spacing="0">A`,
        ),
      );
      assert.match(
        markup,
        /font-family="&#x27;Avandar Symbols&#x27;" font-weight="400" letter-spacing="0">↦/,
      );
    });
  });
});
test("mono uses the code family with the actual body weight", () => {
  const markup = _render({
    children: "Ag12",
    options: { mono: true, fittedSize: 26 },
  });
  assert.match(
    markup,
    /font-family="&#x27;Avandar Circuit&#x27;" font-weight="700"/,
  );
});
test("raw size steps resolve before measured presentation and fitted sizes take precedence", () => {
  const theme = makeResolvedVideoThemeFromSource(_source());
  const expected = Number.parseFloat(theme.mantine.fontSizes["md"]!);
  assert.match(
    _render({ children: "Ag", options: { size: "md" } }),
    new RegExp(`font-size:${expected}px`),
  );
  assert.match(
    _render({ children: "Ag", options: { size: "md", fittedSize: 33 } }),
    /font-size:33px/,
  );
});
test("nested scalar children keep their visible sequence and original accessibility copy", () => {
  const markup = _render({
    children: ["e\u0301", [12, null, false], "ß"],
    options: { fittedSize: 26 },
    transform: "uppercase",
  });
  assert.match(markup, /aria-label="é12ß"/);
  assert.equal(
    [...markup.matchAll(/<tspan[^>]*>(.*?)<\/tspan>/g)]
      .map((match) => {
        return match[1];
      })
      .join(""),
    "É12SS",
  );
});
test("generic rich children fail explicitly instead of losing their styling", () => {
  assert.throws(() => {
    return _render({
      children: createElement("tspan", { fill: "red", children: "Ag" }),
    });
  }, /scalar|rich/i);
});
test("generic FitText applies role transforms", () => {
  const markup = renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source: _source("uppercase"),
      element: "none",
      children: createElement(FitText, {
        text: "straße",
        width: 500,
        fontSize: 24,
        maxLines: 1,
        x: 0,
        y: 0,
      }),
    }),
  );
  assert.equal(
    [...markup.matchAll(/<tspan[^>]*>(.*?)<\/tspan>/g)]
      .map((match) => {
        return match[1];
      })
      .join(""),
    "STRASSE",
  );
});

test("raw role size is used when no fitted size or scale step is supplied", () => {
  const size =
    makeResolvedVideoThemeFromSource(_source()).semantic.text.graphic.body
      .fontSize;
  assert.match(_render({ children: "Ag" }), new RegExp(`font-size:${size}px`));
});

test("generic raw text retains role effects, alpha and overridden stroke color", () => {
  const source = getScopedVideoThemeSource({
    outer: _source(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: {
                  graphic: {
                    body: {
                      alpha: "$atomic.opacity.50",
                      stroke: "$atomic.strokeWidth.sm",
                      glow: "$atomic.glow.halo",
                    },
                  },
                },
              },
            },
          },
        },
      ],
    },
  });
  const markup = renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(Text, {
        x: 0,
        y: 0,
        fill: "#123456",
        children: "Ag",
      }),
    }),
  );
  assert.match(markup, /filter="url\(#[^"]+\)"/);
  assert.match(
    markup,
    /fill="#123456" fill-opacity="0.5" stroke="#123456" stroke-width="2" paint-order="stroke"/,
  );
});

test("classic FitText retains its original uncased text when the role has a transform", () => {
  const source = getScopedVideoThemeSource({
    outer: DEFAULT_VIDEO_THEME_SOURCE,
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: { graphic: { data: { transform: "uppercase" } } },
              },
            },
          },
        },
      ],
    },
  });
  const markup = renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(FitText, {
        text: "straße",
        width: 500,
        fontSize: 24,
        maxLines: 1,
        x: 0,
        y: 0,
      }),
    }),
  );
  assert.match(markup, />straße<\/tspan>/);
  assert.doesNotMatch(markup, /text-transform/);
});
