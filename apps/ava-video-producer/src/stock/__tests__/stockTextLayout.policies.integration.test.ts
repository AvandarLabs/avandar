/** Shared stock preflight policy and single-line sizing regressions. */
import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { wrapTextToLines } from "../primitives/FitText/wrapTextToLines";
import {
  createSingleLineLayoutSlot,
  createWrappedLayoutSlot,
} from "./stockTextLayout.fixtures";

test("generic fitted slots retain classic size and line-limit validation messages", () => {
  const role = createWrappedLayoutSlot().role;
  const invalid = [
    {
      fontSize: 13,
      width: 40,
      maxLines: 1,
      message: "Unsupported fixed text size.",
    },
    {
      fontSize: 14,
      width: NaN,
      maxLines: 1,
      message:
        "Text bounds need a positive finite width and one to eight lines.",
    },
    {
      fontSize: 14,
      width: 40,
      maxLines: 9,
      message:
        "Text bounds need a positive finite width and one to eight lines.",
    },
  ];
  invalid.forEach(({ message, ...bounds }) => {
    assert.throws(
      () => {
        return wrapTextToLines({
          ...bounds,
          role,
          text: "ok",
          // Deliberately passes unsupported size 13 to test runtime validation.
          fontSize: bounds.fontSize as 14,
        });
      },
      { message },
    );
  });
});

test("classic overflow reports retain conservative required widths and exact errors", () => {
  const role = makeResolvedVideoThemeFromSource(DEFAULT_VIDEO_THEME_SOURCE)
    .semantic.text.graphic.data;
  const slot = createWrappedLayoutSlot({ role, text: "WW", width: 20 });
  const report = getTextFitReportFromContent({
    item: slot.item,
    revision: 9,
    slots: [slot],
  });
  assert.equal(report.ok, false);
  assert.equal(report.issues[0].reason, "word-overflow");
  assert.equal(report.issues[0].requiredWidth, 28);
  assert.equal(report.issues[0].availableWidth, 20);
  assert.equal(
    report.issues[0].message,
    "An unbreakable word cannot fit within the declared width.",
  );
});

test("classic line overflow reports preserve the measured line requirement", () => {
  const role = makeResolvedVideoThemeFromSource(DEFAULT_VIDEO_THEME_SOURCE)
    .semantic.text.graphic.data;
  const slot = createWrappedLayoutSlot({ role, text: "one two", width: 32 });
  const report = getTextFitReportFromContent({
    item: slot.item,
    revision: 10,
    slots: [slot],
  });
  assert.equal(report.ok, false);
  assert.equal(report.issues[0].reason, "line-overflow");
  assert.equal(report.issues[0].requiredLines, 2);
  assert.equal(report.issues[0].requiredHeight, 36.4);
});

test("nonfinite authored baselines fail before geometry can reach SVG", () => {
  const slot = createWrappedLayoutSlot({ y: NaN });
  const report = getTextFitReportFromContent({
    item: slot.item,
    revision: 11,
    slots: [slot],
  });
  assert.equal(report.ok, false);
  assert.equal(report.issues[0].reason, "invalid-input");
  assert.equal(report.issues[0].field, "y");
});

test("single-line classic slots accept authored sizes outside fitted steps", () => {
  const role = makeResolvedVideoThemeFromSource(DEFAULT_VIDEO_THEME_SOURCE)
    .semantic.text.graphic.data;
  const widths = [
    [22, 35],
    [26, 41],
    [33, 52],
  ];
  widths.forEach(([fontSize, requiredWidth]) => {
    const slot = createSingleLineLayoutSlot(fontSize, role);
    const passing = getTextFitReportFromContent({
      item: slot.item,
      revision: 12,
      slots: [{ ...slot, width: requiredWidth }],
    });
    const failing = getTextFitReportFromContent({
      item: slot.item,
      revision: 12,
      slots: [{ ...slot, width: requiredWidth - 1 }],
    });
    assert.equal(passing.ok, true);
    assert.equal(passing.layouts[slot.slotId].width, requiredWidth);
    assert.equal(failing.ok, false);
    assert.equal(failing.issues[0].requiredWidth, requiredWidth);
  });
});

test("single-line classic Courier budgets use the actual role instead of a mono guess", () => {
  const base = makeResolvedVideoThemeFromSource(DEFAULT_VIDEO_THEME_SOURCE)
    .semantic.text.graphic.data;
  const courier = createSingleLineLayoutSlot(22, {
    ...base,
    fontId: "courier",
    fontFamily: "Courier New",
  });
  const system = createSingleLineLayoutSlot(22, {
    ...base,
    fontId: "systemMono",
    fontFamily: "monospace",
  });
  const report = getTextFitReportFromContent({
    item: courier.item,
    revision: 13,
    slots: [{ ...courier, width: 41 }],
  });
  assert.equal(report.ok, false);
  assert.equal(report.issues[0].requiredWidth, 42);
  assert.equal(
    getTextFitReportFromContent({
      item: system.item,
      revision: 13,
      slots: [{ ...system, width: 35 }],
    }).ok,
    true,
  );
});

test("generic single-line slots retain full measured runs without wrapping or shrinking", () => {
  [22, 26, 33].forEach((fontSize) => {
    const slot = createSingleLineLayoutSlot(
      fontSize,
      createWrappedLayoutSlot().role,
    );
    const passing = getTextFitReportFromContent({
      item: slot.item,
      revision: 14,
      slots: [slot],
    });
    assert.equal(passing.ok, true);
    const measured = passing.layouts[slot.slotId];
    assert.equal(measured.profile, "generic");
    if (measured.profile !== "generic") {
      return;
    }
    assert.equal(measured.layout.fontSize, fontSize);
    assert.equal(measured.layout.lines.length, 1);
    const failing = getTextFitReportFromContent({
      item: slot.item,
      revision: 14,
      slots: [{ ...slot, width: measured.layout.width - 1 }],
    });
    assert.equal(failing.ok, false);
    assert.equal(failing.issues[0].requiredWidth, measured.layout.width);
    assert.equal(failing.issues[0].reason, "word-overflow");
  });
});

test("single-line slots reject authored paragraph breaks in both profiles", () => {
  const classic = makeResolvedVideoThemeFromSource(DEFAULT_VIDEO_THEME_SOURCE)
    .semantic.text.graphic.data;
  [classic, createWrappedLayoutSlot().role].forEach((role) => {
    const slot = createSingleLineLayoutSlot(22, role);
    const report = getTextFitReportFromContent({
      item: slot.item,
      revision: 15,
      slots: [{ ...slot, text: "W\ni" }],
    });
    assert.equal(report.ok, false);
    assert.equal(report.issues[0].reason, "invalid-input");
    assert.equal(report.issues[0].field, "single-line");
  });
});

test("empty single-line slots reserve zero dimensions in both profiles", () => {
  const classic = makeResolvedVideoThemeFromSource(DEFAULT_VIDEO_THEME_SOURCE)
    .semantic.text.graphic.data;
  [classic, createWrappedLayoutSlot().role].forEach((role) => {
    const slot = { ...createSingleLineLayoutSlot(22, role), text: "" };
    const report = getTextFitReportFromContent({
      item: slot.item,
      revision: 16,
      slots: [slot],
    });
    assert.equal(report.ok, true);
    assert.equal(report.layouts[slot.slotId].width, 0);
    assert.equal(report.layouts[slot.slotId].height, 0);
  });
});
