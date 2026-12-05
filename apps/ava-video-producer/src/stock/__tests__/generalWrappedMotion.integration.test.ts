import assert from "node:assert/strict";
import test from "node:test";
import { prop, propEq } from "@avandar/utils";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import {
  getGeneralSlots as _slots,
  renderGeneral as _render,
} from "./generalWrappedSlots.fixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";

test("overshooting retired stamp clearance follows actual intersecting example ink", () => {
  const original = stockContracts["actor-attribution-split"].defaultInput;
  const input = {
    ...original,
    copy: { ...original.copy, example: "A".repeat(48) },
  };
  const source = getScopedVideoThemeSource({
    outer: getChartSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                motion: {
                  easingProfile: "authored",
                  travel: { easing: [0.3, 2, 0.6, 2] },
                },
              },
            },
          },
        },
      ],
    },
  });
  const report = getTextFitReportFromContent({
    item: "actor-attribution-split",
    revision: 0,
    slots: _slots("actor-attribution-split", input, "figtreeStudio", source),
  });
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "copy.example" && issue.field === "availableBounds"
      );
    }),
  );
});
test("uncertified rough actor outlines reject adjacent generic collaborator labels", () => {
  const source = getScopedVideoThemeSource({
    outer: getChartSource(),
    inner: {
      patches: [
        {
          other: {
            video: { semantic: { sketch: { shape: "$sketch.profile.rough" } } },
          },
        },
      ],
    },
  });
  const report = getTextFitReportFromContent({
    item: "actor-attribution-split",
    revision: 0,
    slots: _slots(
      "actor-attribution-split",
      stockContracts["actor-attribution-split"].defaultInput,
      "figtreeStudio",
      source,
    ),
  });
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "collaborators.0.label" &&
        issue.reason === "unsupported-geometry"
      );
    }),
  );
});

function _getAttributionWeightSource(font: string, weight: string) {
  return getScopedVideoThemeSource({
    outer: getChartSource(font),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: {
                  graphic: {
                    data: {
                      weight,
                      letterSpacing: 0.01,
                      numeric: "tabular-nums",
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
}

test("all twelve admitted primary instances paint attribution labels at checked authored sizes", () => {
  const original = stockContracts["actor-attribution-split"].defaultInput;
  const input = {
    ...original,
    copy: { ...original.copy, choice: "Choose accounts" },
  };
  ["figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
    ["400", "500", "600", "700"].forEach((weight) => {
      const source = _getAttributionWeightSource(font, weight);
      const report = getTextFitReportFromContent({
        item: "actor-attribution-split",
        revision: 0,
        slots: _slots("actor-attribution-split", input, font, source),
      });
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      const markup = _render(
        "actor-attribution-split",
        font,
        150,
        input,
        source,
      );
      assert.match(markup, new RegExp(`font-weight="${weight}"`));
      assert.equal((markup.match(/data-text-slot=/g) ?? []).length, 19);
    });
  });
});

test("repeated attribution paint points to actual source accounts after source reordering", () => {
  const original = stockContracts["actor-attribution-split"].defaultInput;
  const input = {
    ...original,
    accounts: [
      original.accounts[2],
      original.accounts[0],
      original.accounts[1],
    ],
    collaborators: [original.collaborators[1], original.collaborators[0]],
  };
  const slots = _slots("actor-attribution-split", input);
  (
    [
      ["collaborators.0.account", 0],
      ["collaborators.1.account", 2],
      ["accounts.shared.label", 1],
      ["events.0.account", 1],
      ["events.1.account", 1],
      ["events.2.account", 2],
      ["events.3.account", 0],
    ] as const
  ).forEach(([id, index]) => {
    const slot = slots.find((value) => {
      return value.slotId === id;
    })!;
    assert.deepEqual(slot.fieldPath, ["accounts", index, "label"]);
    assert.equal(slot.text, input.accounts[index].label);
  });
  const markup = _render(
    "actor-attribution-split",
    "figtreeStudio",
    119,
    input,
  );
  const report = getTextFitReportFromContent({
    item: "actor-attribution-split",
    revision: 0,
    slots,
  });
  assert.equal(report.ok, true);
  Object.values(report.layouts).forEach((layout) => {
    return assertGeospatialSlotPaint(layout, markup);
  });
});
