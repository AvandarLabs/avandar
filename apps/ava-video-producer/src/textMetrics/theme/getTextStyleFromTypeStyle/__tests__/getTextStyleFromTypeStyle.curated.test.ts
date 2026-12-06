/**
 * Curated stage roles: static weights, failure reasons, and generic
 * presentation.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { getTextRunFromText } from "../../../getTextRunFromText";
import { getTextPresentationFromRun } from "../../getTextPresentationFromRun";
import { getTextStyleFromTypeStyle } from "../getTextStyleFromTypeStyle";
import { makeRole } from "./getTextStyleFromTypeStyle.fixtures";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";

test("curated roles resolve the actual static weight, size, tracking and pixel line height", () => {
  const result = getTextStyleFromTypeStyle({
    role: makeRole({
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
  // Cast bypasses the union to feed a malformed value to the runtime guard.
  const invalidFigures = "invalid" as ResolvedTypeStyle["fontVariantNumeric"];
  const cases = [
    {
      role: makeRole({ fontId: "figtreeStudio", fontWeight: 650 }),
      reason: "unsupported-instance" as const,
    },
    {
      role: makeRole({ fontId: "inter", fontStyle: "italic" }),
      reason: "unsupported-instance" as const,
    },
    {
      role: makeRole({ fontId: "inter", fontVariantNumeric: invalidFigures }),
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

test("tabular mono digits have inherently equal advances for every registered weight", () => {
  [400, 500, 600, 700].forEach((fontWeight) => {
    const result = getTextStyleFromTypeStyle({
      role: makeRole({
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
    role: makeRole({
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
    role: makeRole({ fontId: "inter" }),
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

test("presentation rejects runs with a different numeric figure mode", () => {
  const resolved = getTextStyleFromTypeStyle({
    role: makeRole({ fontId: "figtreeStudio" }),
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
