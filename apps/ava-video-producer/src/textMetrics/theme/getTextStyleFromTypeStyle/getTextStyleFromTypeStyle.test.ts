/** Theme geometry and presentation contracts for classic and curated roles. */
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { makeResolvedVideoThemeFromLibrary } from "../../../videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary";
import {
  BUILT_IN_VIDEO_THEMES,
  makeVideoThemeLibraryFromDocuments,
} from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import {
  VIDEO_FONT_IDS,
  VIDEO_FONT_SCHEMA_IDS,
  VideoFonts,
} from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { VideoThemeError } from "../../../videoTheme/VideoThemeError";
import { VideoThemeSchemas } from "../../../videoTheme/VideoThemeSchemas/VideoThemeSchemas";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { ClassicTextMetrics } from "../../compatibility/ClassicTextMetrics/ClassicTextMetrics";
import { getTextRunFromText } from "../../getTextRunFromText";
import { getTextPresentationFromRun } from "../getTextPresentationFromRun";
import { getTextStyleFromTypeStyle } from "./getTextStyleFromTypeStyle";
import type {
  ResolvedTypeStyle,
  VideoThemeDocument,
} from "../../../videoTheme/videoTheme.types";

const CLASSIC = makeResolvedVideoThemeFromLibrary({
  library: BUILT_IN_VIDEO_THEMES,
  themeId: "classic",
});
function _role(extra: Partial<ResolvedTypeStyle> = {}): ResolvedTypeStyle {
  return { ...CLASSIC.semantic.text.stage.heading, ...extra };
}
function _document(weight = 600): VideoThemeDocument {
  return {
    schemaVersion: 1,
    id: "measured-test",
    label: "Measured test",
    extends: "classic",
    other: {
      video: {
        atomic: {
          fontFamily: { primary: "figtreeStudio", code: "jetbrainsMono" },
          fontWeight: { custom: weight },
        },
        semantic: {
          text: {
            graphic: {
              label: {
                family: "$atomic.fontFamily.primary",
                size: "$fontSizes.md",
                color: "$color.text",
                weight: "$atomic.fontWeight.custom",
              },
            },
          },
        },
      },
    },
    overrides: {
      scoped: {
        other: {
          video: {
            semantic: {
              text: {
                graphic: {
                  label: {
                    family: "$atomic.fontFamily.code",
                    size: "$fontSizes.md",
                    color: "$color.text",
                    weight: "$atomic.fontWeight.custom",
                  },
                },
              },
            },
          },
        },
      },
    },
  };
}

test("edited legacy stage roles retain classic geometry and presentation attributes", () => {
  const role = _role({ fontSize: 77, fontWeight: 650 });
  const result = getTextStyleFromTypeStyle({
    role,
    sizePx: 69,
    defaultLineHeight: 1.22,
  });
  assert.equal(result.ok, true);
  assert.ok(result.ok && result.value.profile === "classic");
  assert.equal(result.value.fontSize, 69);
  assert.equal(result.value.metrics, ClassicTextMetrics);
  assert.deepEqual(getTextPresentationFromRun({ style: result.value }), {
    profile: "classic",
    attributes: {},
  });
});

test("curated roles resolve the actual static weight, size, tracking and pixel line height", () => {
  const result = getTextStyleFromTypeStyle({
    role: _role({
      fontId: "figtreeStudio",
      fontWeight: 600,
      letterSpacing: -0.02,
    }),
    sizePx: 40,
    defaultLineHeight: 1.22,
  });
  assert.ok(result.ok && result.value.profile === "generic");
  assert.equal(result.value.font.instanceId, "600");
  assert.equal(result.value.font.weight, 600);
  assert.equal(result.value.fontSize, 40);
  assert.equal(result.value.tracking, -0.8);
  assert.equal(result.value.lineHeight, 44.800000000000004);
  assert.equal(result.value.metricsSha256?.length, 64);
  assert.ok((result.value.fallbacks?.length ?? 0) > 0);
});

test("unsupported weight, style and figures return structured failure reasons", () => {
  // Invalid runtime figure value bypasses the union to test the runtime guard.
  const invalidFigures = "invalid" as ResolvedTypeStyle["fontVariantNumeric"];
  const cases = [
    {
      role: _role({ fontId: "figtreeStudio", fontWeight: 650 }),
      reason: "unsupported-instance" as const,
    },
    {
      role: _role({ fontId: "inter", fontStyle: "italic" }),
      reason: "unsupported-instance" as const,
    },
    {
      role: _role({ fontId: "inter", fontVariantNumeric: invalidFigures }),
      reason: "unsupported-feature" as const,
    },
  ];
  cases.forEach(({ role, reason }) => {
    const result = getTextStyleFromTypeStyle({
      role,
      sizePx: 40,
      defaultLineHeight: 1.22,
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.issues[0]?.reason, reason);
    }
  });
});

test("theme schema, scoped precedence and snapshot round trips retain curated role identity", () => {
  const serializedDocument = JSON.stringify(_document());
  const document = VideoThemeSchemas.parseVideoThemeDocument(
    JSON.parse(serializedDocument),
  );
  const library = makeVideoThemeLibraryFromDocuments([document]);
  const snapshot = VideoThemeSnapshots.fromLibrary({
    library,
    themeId: document.id,
  });
  const serializedSnapshot = JSON.stringify(snapshot);
  const ordinary = VideoThemeSnapshots.toResolvedTheme({
    snapshot: JSON.parse(serializedSnapshot),
    overrideIds: [],
  });
  const scoped = VideoThemeSnapshots.toResolvedTheme({
    snapshot,
    overrideIds: ["scoped"],
  });
  assert.equal(ordinary.semantic.text.graphic.label.fontId, "figtreeStudio");
  assert.equal(scoped.semantic.text.graphic.label.fontId, "jetbrainsMono");
  assert.deepEqual(
    scoped.semantic.text.stage.heading,
    ordinary.semantic.text.stage.heading,
  );
  assert.equal(scoped.atomic.fontFamily.primary, "figtreeStudio");
  assert.equal(
    VideoFonts.getVideoFontIdFromStack(
      ordinary.semantic.text.graphic.label.fontFamily,
    ),
    "figtreeStudio",
  );
});

test("a 650 theme request fails at its role path with supported weight guidance", () => {
  assert.throws(
    () => {
      return makeResolvedVideoThemeFromLibrary({
        library: makeVideoThemeLibraryFromDocuments([_document(650)]),
        themeId: "measured-test",
      });
    },
    (error) => {
      assert.ok(error instanceof VideoThemeError);
      assert.ok(
        error.issues.some(({ path, message }) => {
          return (
            path === "text.graphic.label" && /400.*500.*600.*700/.test(message)
          );
        }),
      );
      return true;
    },
  );
});

test("undefined snapshots and legacy persisted stacks preserve classic eligibility", () => {
  const theme = VideoThemeSnapshots.toResolvedTheme({
    snapshot: undefined,
    overrideIds: [],
  });
  assert.deepEqual(
    theme.semantic.text.stage.heading,
    CLASSIC.semantic.text.stage.heading,
  );
  (["arial", "courier", "figtree", "systemMono"] as const).forEach((fontId) => {
    const role = _role({ fontId });
    const result = getTextStyleFromTypeStyle({
      role,
      sizePx: 40,
      defaultLineHeight: 1.22,
    });
    assert.ok(result.ok && result.value.profile === "classic");
  });
  assert.equal(
    VideoFonts.getVideoFontIdFromStack("'Courier New', monospace"),
    "courier",
  );
});

test("tabular mono digits have inherently equal advances for every registered weight", () => {
  [400, 500, 600, 700].forEach((fontWeight) => {
    const result = getTextStyleFromTypeStyle({
      role: _role({
        fontId: "jetbrainsMono",
        fontWeight,
        fontVariantNumeric: "tabular-nums",
      }),
      sizePx: 40,
      defaultLineHeight: 1.22,
    });
    assert.ok(result.ok && result.value.profile === "generic");
    assert.equal(result.value.font.numericVariants.tabular.mode, "inherent");
    assert.equal(
      new Set(
        Object.values(result.value.font.numericVariants.normal.glyphs).map(
          ({ advance }) => {
            return advance;
          },
        ),
      ).size,
      1,
    );
  });
});

test("HTML and SVG share exact primary and fallback spans with restricted shaping", () => {
  const styleResult = getTextStyleFromTypeStyle({
    role: _role({
      fontId: "figtreeStudio",
      fontWeight: 600,
      letterSpacing: 0.02,
      fontVariantNumeric: "tabular-nums",
    }),
    sizePx: 40,
    defaultLineHeight: 1.22,
  });
  assert.ok(styleResult.ok && styleResult.value.profile === "generic");
  const runResult = getTextRunFromText({
    text: "A↦B␍",
    style: styleResult.value,
  });
  assert.ok(runResult.ok);
  const presentation = getTextPresentationFromRun({
    style: styleResult.value,
    run: runResult.value,
  });
  assert.equal(presentation.profile, "generic");
  assert.equal(presentation.attributes.fontKerning, "none");
  assert.equal(presentation.attributes.fontSynthesis, "none");
  assert.equal(presentation.attributes.fontOpticalSizing, "none");
  assert.equal(presentation.attributes.fontVariantLigatures, "none");
  assert.equal(presentation.attributes.fontVariantNumeric, "tabular-nums");
  assert.deepEqual(
    presentation.spans.map(({ fontWeight }) => {
      return fontWeight;
    }),
    [600, 400, 600, 400],
  );
  assert.deepEqual(
    presentation.spans.map(({ x }) => {
      return x;
    }),
    runResult.value.graphemes.map(({ x }) => {
      return x;
    }),
  );
  assert.deepEqual(
    presentation.spans.map(({ start, end }) => {
      return [start, end];
    }),
    [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
    ],
  );
  assert.equal(presentation.spans[0]?.fontFamily, "'Avandar Grove'");
  assert.notEqual(
    presentation.spans[1]?.fontFamily,
    presentation.spans[0]?.fontFamily,
  );
});

test("generic presentation refuses a run measured with a different drawn size", () => {
  const resolved = getTextStyleFromTypeStyle({
    role: _role({ fontId: "inter" }),
    sizePx: 40,
    defaultLineHeight: 1.22,
  });
  assert.ok(resolved.ok && resolved.value.profile === "generic");
  const measured = getTextRunFromText({
    text: "A",
    style: { ...resolved.value, fontSize: 20 },
  });
  assert.ok(measured.ok);
  assert.throws(() => {
    return getTextPresentationFromRun({
      style: resolved.value,
      run: measured.value,
    });
  }, /run.*style/i);
});

test("a scoped primary atom changes linked roles while explicit code overrides win", () => {
  const document = _document();
  const library = makeVideoThemeLibraryFromDocuments([document]);
  const theme = makeResolvedVideoThemeFromLibrary({
    library,
    themeId: document.id,
    scope: {
      overrideIds: ["scoped"],
      patches: [
        {
          other: {
            video: {
              atomic: { fontFamily: { primary: "inter" } },
              semantic: {
                text: {
                  graphic: {
                    heading: {
                      family: "$atomic.fontFamily.primary",
                      size: "$fontSizes.md",
                      color: "$color.text",
                      weight: "$atomic.fontWeight.custom",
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
  assert.equal(theme.semantic.text.graphic.heading.fontId, "inter");
  assert.equal(theme.semantic.text.graphic.label.fontId, "jetbrainsMono");
  assert.deepEqual(
    theme.semantic.text.stage.heading,
    CLASSIC.semantic.text.stage.heading,
  );
});

test("schemas and admitted picker include the three curated studio families", () => {
  assert.deepEqual(VIDEO_FONT_IDS, [
    "figtree",
    "arial",
    "courier",
    "systemMono",
    "figtreeStudio",
    "inter",
    "jetbrainsMono",
  ]);
  assert.deepEqual(VIDEO_FONT_SCHEMA_IDS, VIDEO_FONT_IDS);
  const schema = JSON.stringify(VideoThemeSchemas.makeJsonSchema());
  ["figtreeStudio", "inter", "jetbrainsMono"].forEach((fontId) => {
    assert.ok(schema.includes(`"${fontId}"`));
  });
});

test("presentation rejects runs with a different numeric figure mode", () => {
  const resolved = getTextStyleFromTypeStyle({
    role: _role({ fontId: "figtreeStudio" }),
    sizePx: 40,
    defaultLineHeight: 1.22,
  });
  assert.ok(resolved.ok && resolved.value.profile === "generic");
  const normalStyle = resolved.value;
  const tabularStyle = { ...normalStyle, figures: "tabular" as const };
  const normalRun = getTextRunFromText({ text: "112", style: normalStyle });
  const tabularRun = getTextRunFromText({ text: "112", style: tabularStyle });
  assert.ok(normalRun.ok && tabularRun.ok);
  assert.throws(() => {
    return getTextPresentationFromRun({
      style: normalStyle,
      run: tabularRun.value,
    });
  }, /run.*style/i);
  assert.throws(() => {
    return getTextPresentationFromRun({
      style: tabularStyle,
      run: normalRun.value,
    });
  }, /run.*style/i);
});

test("classic roles reject nonfinite and nonpositive computed dimensions", () => {
  const cases = [
    { sizePx: NaN, role: _role(), field: "fontSize" },
    { sizePx: 0, role: _role(), field: "fontSize" },
    { sizePx: -1, role: _role(), field: "fontSize" },
    { sizePx: Infinity, role: _role(), field: "fontSize" },
    { sizePx: 40, role: _role({ lineHeight: NaN }), field: "lineHeight" },
    { sizePx: 40, role: _role({ lineHeight: Infinity }), field: "lineHeight" },
    { sizePx: 40, role: _role({ lineHeight: 0 }), field: "lineHeight" },
    { sizePx: 40, role: _role({ lineHeight: -1 }), field: "lineHeight" },
    { sizePx: 40, role: _role({ letterSpacing: NaN }), field: "tracking" },
    { sizePx: 40, role: _role({ letterSpacing: Infinity }), field: "tracking" },
    {
      sizePx: 40,
      role: _role({ letterSpacing: -Infinity }),
      field: "tracking",
    },
  ];
  cases.forEach(({ role, sizePx, field }) => {
    const result = getTextStyleFromTypeStyle({
      role,
      sizePx,
      defaultLineHeight: 1.22,
    });
    assert.equal(result.ok, false, `${field}: ${String(sizePx)}`);
    assert.ok(
      !result.ok &&
        result.issues.some((issue) => {
          return issue.reason === "invalid-input" && issue.field === field;
        }),
    );
  });
});

test("classic roles reject nonfinite default line height and computed overflow", () => {
  const role = _role({ lineHeight: undefined });
  [NaN, Infinity, -Infinity, 0, -1].forEach((defaultLineHeight) => {
    const result = getTextStyleFromTypeStyle({
      role,
      sizePx: 40,
      defaultLineHeight,
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.ok(
        result.issues.some((issue) => {
          return (
            issue.reason === "invalid-input" && issue.field === "lineHeight"
          );
        }),
      );
    }
  });
  const result = getTextStyleFromTypeStyle({
    role: _role({ lineHeight: 2, letterSpacing: 2 }),
    sizePx: Number.MAX_VALUE,
    defaultLineHeight: 1.22,
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.deepEqual(result.issues.map(prop("field")), [
      "lineHeight",
      "tracking",
    ]);
  }
});

test("valid classic dimensions and finite negative tracking preserve the exact result", () => {
  const role = _role({ letterSpacing: -0.02, lineHeight: 1.25 });
  const result = getTextStyleFromTypeStyle({
    role,
    sizePx: 40,
    defaultLineHeight: 1.22,
  });
  assert.deepEqual(result, {
    ok: true,
    value: {
      profile: "classic",
      role,
      fontSize: 40,
      lineHeight: 50,
      tracking: -0.8,
      metrics: ClassicTextMetrics,
    },
  });
});
