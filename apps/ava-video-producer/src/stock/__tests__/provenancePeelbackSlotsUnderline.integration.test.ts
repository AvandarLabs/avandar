import assert from "node:assert/strict";
import test from "node:test";
/** Underline stroke and empty-locator clearance tests for Provenance. */
import { propEq } from "@avandar/utils";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralPdfProvenanceFixtures as fixtures } from "./GeneralPdfProvenanceFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "provenance-peelback";

function _patchSource(
  semantic: Record<string, unknown>,
  font = "figtreeStudio",
  lineHeight = 1.5,
) {
  return getScopedVideoThemeSource({
    outer: getChartSource(font, lineHeight),
    inner: { patches: [{ other: { video: { semantic } } }] },
  });
}

function _hasIssue(
  report: TextFitReport,
  slotId: string,
  reason: string,
  field?: string,
): boolean {
  return report.issues.some((issue) => {
    return (
      issue.slotId === slotId &&
      issue.reason === reason &&
      (field === undefined || issue.field === field)
    );
  });
}

test("provenance peelback enforces underline stroke collision against selected excerpt lines and focal link intrusion", () => {
  const base = stockContracts[preset].defaultInput;
  const twoLineSelected = {
    ...base,
    sources: [
      {
        ...base.sources[0],
        excerpt: `${"W".repeat(30)} ${"W".repeat(20)}`,
      },
      base.sources[1],
    ],
  };
  const safeStroke = fixtures.report(
    preset,
    twoLineSelected,
    _patchSource({ stroke: { hairline: 1, scale: 1 } }, "figtreeStudio", 1.5),
  );
  assert.equal(safeStroke.ok, true, JSON.stringify(safeStroke.issues));

  const collidingStroke = fixtures.report(
    preset,
    twoLineSelected,
    _patchSource({ stroke: { hairline: 8, scale: 2 } }, "figtreeStudio", 1.5),
  );
  assert.ok(
    _hasIssue(collidingStroke, "sources.0.excerpt", "height-overflow"),
    JSON.stringify(collidingStroke.issues),
  );

  const thickFocalLinkSlots = fixtures.slots(
    preset,
    base,
    _patchSource({ stroke: { hairline: 12, scale: 3 } }, "figtreeStudio", 1.5),
  );
  const selectedTitleBounds = thickFocalLinkSlots.find(
    propEq("slotId", "sources.0.title"),
  )!.availableBounds!;
  assert.equal(selectedTitleBounds.x, 2);
  const thickFocalLink = fixtures.report(
    preset,
    base,
    _patchSource({ stroke: { hairline: 12, scale: 3 } }, "figtreeStudio", 1.5),
  );
  assert.ok(
    _hasIssue(thickFocalLink, "sources.0.excerpt", "height-overflow"),
    JSON.stringify(thickFocalLink.issues),
  );
});

test("provenance peelback rejects line-0 descender and text-stroke collisions with citation underline", () => {
  const base = stockContracts[preset].defaultInput;
  (["figtreeStudio", "inter"] as const).forEach((font) => {
    const descenderHit = fixtures.report(
      preset,
      base,
      _patchSource({ stroke: { hairline: 2, scale: 1 } }, font, 1.5),
    );
    assert.ok(
      _hasIssue(descenderHit, "sources.0.excerpt", "height-overflow"),
      `${font}:${JSON.stringify(descenderHit.issues)}`,
    );
  });
  const monoHit = fixtures.report(
    preset,
    base,
    _patchSource({ stroke: { hairline: 4, scale: 1 } }, "jetbrainsMono", 1.5),
  );
  assert.ok(
    _hasIssue(monoHit, "sources.0.excerpt", "height-overflow"),
    JSON.stringify(monoHit.issues),
  );
  const strokeHit = fixtures.report(
    preset,
    {
      ...base,
      sources: [{ ...base.sources[0], excerpt: "AAAA" }, base.sources[1]],
    },
    _patchSource(
      {
        stroke: { hairline: 5, scale: 1 },
        text: { graphic: { data: { stroke: 4 } } },
      },
      "figtreeStudio",
      1.5,
    ),
  );
  assert.ok(
    _hasIssue(strokeHit, "sources.0.excerpt", "height-overflow"),
    JSON.stringify(strokeHit.issues),
  );
});

test("provenance peelback preserves title-to-excerpt clearance when enabled locator is empty or whitespace", () => {
  const base = stockContracts[preset].defaultInput;
  ["", "   "].forEach((locator) => {
    const unselectedOverlap = fixtures.report(
      preset,
      {
        ...base,
        showLocators: true,
        sources: [
          base.sources[0],
          {
            ...base.sources[1],
            title: "W".repeat(30),
            locator,
            excerpt: "HHHH",
          },
        ],
      },
      getChartSource("figtreeStudio", 3.5),
    );
    assert.ok(
      _hasIssue(unselectedOverlap, "sources.1.title", "height-overflow") &&
        _hasIssue(unselectedOverlap, "sources.1.excerpt", "height-overflow"),
      `unselected/${JSON.stringify(locator)}:${JSON.stringify(unselectedOverlap.issues)}`,
    );
  });
  const selectedOverlap = fixtures.report(
    preset,
    {
      ...base,
      showLocators: true,
      sources: [
        {
          ...base.sources[0],
          title: "W".repeat(30),
          locator: "",
          excerpt: "HHHH",
        },
        base.sources[1],
      ],
    },
    getChartSource("figtreeStudio", 4.5),
  );
  assert.ok(
    _hasIssue(selectedOverlap, "sources.0.title", "height-overflow") &&
      _hasIssue(selectedOverlap, "sources.0.excerpt", "height-overflow"),
    JSON.stringify(selectedOverlap.issues),
  );
});
