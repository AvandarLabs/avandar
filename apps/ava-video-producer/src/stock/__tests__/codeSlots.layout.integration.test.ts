import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { BUILT_IN_VIDEO_THEMES } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { getScanLinesFieldSlot } from "../presets/ScanLines/getScanLinesTextSlots";
import { stockContracts } from "../registry/stockContracts";
import { StockGraphic } from "../StockGraphic/StockGraphic";
import { getRenderedTextFitReport } from "../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { getCodeSource, getCodeReport, renderCode } from "./codeSlots.fixtures";
import type { VideoThemePatch } from "../../videoTheme/videoTheme.types";
import type { StockRequest } from "../contracts/StockContract.types";

test("the last scan row uses the panel edge without reserving an unpainted separator", () => {
  const theme = makeResolvedVideoThemeFromSource(getCodeSource());
  const slot = getScanLinesFieldSlot({
    text: "field",
    index: 5,
    theme,
    isLast: true,
  });
  assert.ok(slot.availableBounds);
  assert.equal(
    slot.availableBounds.y + slot.availableBounds.height,
    486 -
      (theme.components.Panel.strokeWidth * theme.semantic.stroke.scale) / 2,
  );
});
test("rough generic code geometry fails explicitly while classic remains supported", () => {
  (["scan-lines"] as const).forEach((preset) => {
    const source = getScopedVideoThemeSource({
      outer: getCodeSource(),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: {
                  sketch: {
                    box: { roughness: 2, bowing: 2, seed: 1, randomness: 1 },
                  },
                },
              },
            },
          },
        ],
      },
    });
    const report = getCodeReport(
      preset,
      stockContracts[preset].defaultInput,
      source,
    );
    assert.equal(report.ok, false);
    assert.ok(report.issues.some(propEq("reason", "unsupported-geometry")));
    assert.throws(() => {
      return renderCode(preset, stockContracts[preset].defaultInput, source);
    }, /unsupported-geometry/);
  });
});

test("first scan row uses the panel interior without inventing a preceding separator", () => {
  const theme = makeResolvedVideoThemeFromSource(getCodeSource());
  const slot = getScanLinesFieldSlot({
    text: "field",
    index: 0,
    theme,
    isLast: false,
  });
  assert.equal(
    slot.availableBounds?.y,
    142 +
      (theme.components.Panel.strokeWidth * theme.semantic.stroke.scale) / 2,
  );
});

test("middle scan rows clear the painted lower edge of their preceding separator", () => {
  const theme = makeResolvedVideoThemeFromSource(getCodeSource());
  const slot = getScanLinesFieldSlot({
    text: "field",
    index: 1,
    theme,
    isLast: false,
  });
  assert.equal(
    slot.availableBounds?.y,
    207 + (theme.semantic.stroke.hairline * theme.semantic.stroke.scale) / 2,
  );
});

function _figtreeSource(patch: VideoThemePatch) {
  const snapshot = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "figtree-studio",
  });
  return getScopedVideoThemeSource({
    outer: VideoThemeSnapshots.toSource({ snapshot, overrideIds: [] }),
    inner: { patches: [patch] },
  });
}

function _drawStock(
  request: StockRequest,
  source: ReturnType<typeof getScopedVideoThemeSource>,
  frame: number,
): string {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(StockGraphic, { ...request, frame }),
    }),
  );
}

test("a Code Focus line number must stay within its window", () => {
  const request = { preset: "code-focus" } as const;
  const outerSource = _figtreeSource({
    other: {
      video: {
        semantic: {
          text: {
            graphic: {
              lineNumber: { size: "$fontSizes.140" },
            },
          },
        },
      },
    },
  });
  const report = getRenderedTextFitReport({
    request,
    outerSource,
    frames: [150],
  });
  assert.ok(
    report.issues.some(({ slotId, reason }) => {
      return slotId === "lines.0.gutter" && reason === "word-overflow";
    }),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return _drawStock(request, outerSource, 150);
  }, /lines\.0\.gutter: word-overflow/u);
});

test("a Terminal Type step must stay within its window body", () => {
  const preset = "terminal-type";
  const input = stockContracts[preset].defaultInput;
  const request = {
    preset,
    input: {
      ...input,
      steps: [{ text: "Ŵ", detail: "1" }],
    },
  } satisfies StockRequest;
  const outerSource = _figtreeSource({
    fontSizes: { "200": "200px" },
    other: {
      video: {
        semantic: {
          text: {
            graphic: {
              code: { size: "$fontSizes.200" },
            },
          },
        },
      },
    },
  });
  const report = getRenderedTextFitReport({
    request,
    outerSource,
    frames: [150],
  });
  assert.ok(
    report.issues.some(({ slotId, reason }) => {
      return slotId === "steps.0.text" && reason === "height-overflow";
    }),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return _drawStock(request, outerSource, 150);
  }, /steps\.0\.text: height-overflow/u);
});

test("Terminal Type counts each source prefix once when uppercase expands glyphs", () => {
  const preset = "terminal-type";
  const command = "ß".repeat(33);
  const request = {
    preset,
    input: {
      ...stockContracts[preset].defaultInput,
      command,
    },
  } as const;
  const outerSource = _figtreeSource({
    fontSizes: { "4xl": "16px" },
    other: {
      video: {
        semantic: {
          text: {
            graphic: {
              field: { transform: "uppercase" },
            },
          },
        },
      },
    },
  });
  const report = getRenderedTextFitReport({ request, outerSource });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const settled = _drawStock(request, outerSource, 150);
  const text = settled.match(
    /<text\b[^>]*data-text-slot="command"[^>]*>.*?<\/text>/u,
  )?.[0];
  assert.ok(text);
  assert.equal([...text.matchAll(/>S<\/tspan>/gu)].length, 66);
  const typing = _drawStock(request, outerSource, 30);
  const prefix = typing.match(
    /aria-label="(ß+)" data-text-slot="command"/u,
  )?.[1];
  assert.ok(prefix && prefix.length < command.length);
  const caret = typing.match(
    /<rect x="([^"]+)" y="192" width="10" height="23"/u,
  );
  assert.ok(caret);
  assert.ok(
    Math.abs(Number(caret[1]) - (134 + 19.2 * prefix.length)) < 0.000001,
  );
});

test("rejected code window titles still expose issues from the body", () => {
  const unsupported = "\u{10ffff}";
  const focus = stockContracts["code-focus"].defaultInput;
  const terminal = stockContracts["terminal-type"].defaultInput;
  const cases = [
    {
      request: {
        preset: "code-focus",
        input: { ...focus, title: unsupported, footer: unsupported },
      },
      bodySlot: "footer",
    },
    {
      request: {
        preset: "terminal-type",
        input: { ...terminal, title: unsupported, command: unsupported },
      },
      bodySlot: "command",
    },
  ] as const satisfies ReadonlyArray<{
    request: StockRequest;
    bodySlot: string;
  }>;
  const outerSource = _figtreeSource({});
  cases.forEach(({ request, bodySlot }) => {
    const report = getRenderedTextFitReport({
      request,
      outerSource,
      frames: [150],
    });
    const missingGlyphSlots = report.issues
      .filter(({ reason }) => {
        return reason === "missing-glyph";
      })
      .map(({ slotId }) => {
        return slotId;
      });
    assert.deepEqual(
      missingGlyphSlots.sort(),
      [bodySlot, "title"],
      JSON.stringify(report.issues),
    );
  });
});

test("Terminal Type reports the prompt mark escaping the window", () => {
  const preset = "terminal-type";
  const request = {
    preset,
    input: { ...stockContracts[preset].defaultInput, command: "." },
  } satisfies StockRequest;
  const outerSource = _figtreeSource({ fontSizes: { "4xl": "128px" } });
  const report = getRenderedTextFitReport({
    request,
    outerSource,
    frames: [150],
  });
  assert.ok(report.layouts.command, JSON.stringify(report.issues));
  assert.ok(
    report.issues.some(({ slotId, reason }) => {
      return slotId === "prompt.symbol" && reason === "height-overflow";
    }),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return _drawStock(request, outerSource, 150);
  }, /prompt\.symbol: height-overflow/u);
});

test("Terminal Type measures response ink against the actual rounded corners", () => {
  const preset = "terminal-type";
  const request = {
    preset,
    input: { ...stockContracts[preset].defaultInput, response: "W".repeat(31) },
  } satisfies StockRequest;
  const fontSizes = { "2xl": "40px" };
  const outerSource = _figtreeSource({
    fontSizes,
    other: { video: { semantic: { corner: { cell: 100 } } } },
  });
  const rectangular = _figtreeSource({
    fontSizes,
    other: {
      video: {
        semantic: {
          corner: { cell: 0 },
        },
      },
    },
  });
  assert.doesNotThrow(() => {
    return _drawStock(request, rectangular, 150);
  });
  const report = getRenderedTextFitReport({
    request,
    outerSource,
    frames: [150],
  });
  assert.ok(
    report.issues.some(({ slotId, reason }) => {
      return slotId === "response" && reason === "word-overflow";
    }),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return _drawStock(request, outerSource, 150);
  }, /response: word-overflow/u);
});
