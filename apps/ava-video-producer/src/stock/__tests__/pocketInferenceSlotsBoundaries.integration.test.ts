import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_INPUT } from "../presets/PocketInference/PocketInference.fixtures";
import { JournalParameterOfflinePocketFixtures } from "./JournalParameterOfflinePocketFixtures";

const { patchDataText, patchTheme, report } =
  JournalParameterOfflinePocketFixtures;

function _patchDefaultStroke(font: string, width: number, multiplier: number) {
  return patchTheme({
    font,
    patch: {
      other: {
        video: {
          atomic: { strokeWidth: { heavy: width } },
          semantic: {
            stroke: {
              default: "$atomic.strokeWidth.heavy",
              multiplier,
            },
          },
        },
      },
    },
  });
}

function _patchCornerScale(font: string, multiplier: number) {
  return patchTheme({
    font,
    patch: {
      other: {
        video: {
          semantic: { corner: { multiplier } },
        },
      },
    },
  });
}

test("pocket-inference separates faces on the same accent stroke boundary", () => {
  const figtree = report(
    "pocket-inference",
    DEFAULT_INPUT,
    _patchDefaultStroke("figtreeStudio", 12, 1),
  );
  const mono = report(
    "pocket-inference",
    DEFAULT_INPUT,
    _patchDefaultStroke("jetbrainsMono", 12, 1),
  );
  assert.equal(figtree.ok, true);
  assert.equal(mono.ok, false);
  assert.ok(
    mono.issues.some((issue) => {
      return (
        issue.slotId === "response.label" && issue.reason === "height-overflow"
      );
    }),
  );
});

test("pocket-inference tightens moving cartridge labels against phone rounded corners", () => {
  const wideDetail = {
    ...DEFAULT_INPUT,
    model: { label: "Local model", detail: "W".repeat(17) },
  };
  const phoneInter = report(
    "pocket-inference",
    { ...wideDetail, deviceShape: "phone" },
    _patchCornerScale("inter", 3),
  );
  const phoneMono = report(
    "pocket-inference",
    { ...wideDetail, deviceShape: "phone" },
    _patchCornerScale("jetbrainsMono", 3),
  );
  const tabletInter = report(
    "pocket-inference",
    { ...wideDetail, deviceShape: "tablet" },
    _patchCornerScale("inter", 3),
  );
  assert.equal(phoneInter.ok, false);
  assert.ok(
    phoneInter.issues.some((issue) => {
      return (
        issue.slotId === "model.detail" && issue.reason === "word-overflow"
      );
    }),
  );
  assert.equal(phoneMono.ok, true);
  assert.equal(tabletInter.ok, true);
});

test("pocket-inference rejects response accent border and casing stroke collisions", () => {
  const heavyAccent = report(
    "pocket-inference",
    DEFAULT_INPUT,
    _patchDefaultStroke("figtreeStudio", 12, 2),
  );
  assert.equal(heavyAccent.ok, false);
  assert.ok(
    heavyAccent.issues.some((issue) => {
      return (
        issue.slotId === "response.label" && issue.reason === "height-overflow"
      );
    }),
  );
  const heavyCasing = report(
    "pocket-inference",
    DEFAULT_INPUT,
    _patchDefaultStroke("figtreeStudio", 12, 2.5),
  );
  assert.equal(heavyCasing.ok, false);
  assert.ok(
    heavyCasing.issues.some((issue) => {
      return (
        issue.slotId === "copy.boundary" && issue.reason === "height-overflow"
      );
    }),
  );
});

test("pocket-inference enforces symmetric vertical clearance between response lines", () => {
  const wrappedLine = "W".repeat(44);
  const wideSpacing = patchDataText({
    font: "figtreeStudio",
    lineHeight: 1.8,
    letterSpacing: 0.25,
  });
  const singleLine = report(
    "pocket-inference",
    { ...DEFAULT_INPUT, response: { label: "R", lines: [wrappedLine] } },
    wideSpacing,
  );
  const twoLines = report(
    "pocket-inference",
    {
      ...DEFAULT_INPUT,
      response: { label: "R", lines: [wrappedLine, "Second line"] },
    },
    wideSpacing,
  );
  assert.equal(singleLine.ok, true);
  assert.equal(twoLines.ok, false);
  assert.ok(
    twoLines.issues.some((issue) => {
      return (
        issue.slotId === "response.lines.0" &&
        issue.reason === "height-overflow"
      );
    }),
  );
  assert.ok(
    twoLines.issues.some((issue) => {
      return (
        issue.slotId === "response.lines.1" &&
        issue.reason === "height-overflow"
      );
    }),
  );
});
