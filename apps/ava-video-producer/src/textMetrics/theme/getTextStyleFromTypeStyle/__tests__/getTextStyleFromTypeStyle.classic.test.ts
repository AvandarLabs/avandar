/** Classic stage roles: presentation, eligibility, and dimension checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { VideoFonts } from "../../../../videoTheme/videoFontRegistry/VideoFonts";
import { VideoThemeSnapshots } from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { ClassicTextMetrics } from "../../../compatibility/ClassicTextMetrics/ClassicTextMetrics";
import { getTextPresentationFromRun } from "../../getTextPresentationFromRun";
import { getTextStyleFromTypeStyle } from "../getTextStyleFromTypeStyle";
import { CLASSIC, makeRole } from "./getTextStyleFromTypeStyle.fixtures";

test("edited legacy stage roles retain classic geometry and presentation attributes", () => {
  const role = makeRole({ fontSize: 77, fontWeight: 650 });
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
    const role = makeRole({ fontId });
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

test("classic roles reject nonfinite and nonpositive computed dimensions", () => {
  const cases = [
    { sizePx: NaN, role: makeRole(), field: "fontSize" },
    { sizePx: 0, role: makeRole(), field: "fontSize" },
    { sizePx: -1, role: makeRole(), field: "fontSize" },
    { sizePx: Infinity, role: makeRole(), field: "fontSize" },
    { sizePx: 40, role: makeRole({ lineHeight: NaN }), field: "lineHeight" },
    {
      sizePx: 40,
      role: makeRole({ lineHeight: Infinity }),
      field: "lineHeight",
    },
    { sizePx: 40, role: makeRole({ lineHeight: 0 }), field: "lineHeight" },
    { sizePx: 40, role: makeRole({ lineHeight: -1 }), field: "lineHeight" },
    { sizePx: 40, role: makeRole({ letterSpacing: NaN }), field: "tracking" },
    {
      sizePx: 40,
      role: makeRole({ letterSpacing: Infinity }),
      field: "tracking",
    },
    {
      sizePx: 40,
      role: makeRole({ letterSpacing: -Infinity }),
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
  const role = makeRole({ lineHeight: undefined });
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
    role: makeRole({ lineHeight: 2, letterSpacing: 2 }),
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
  const role = makeRole({ letterSpacing: -0.02, lineHeight: 1.25 });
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
