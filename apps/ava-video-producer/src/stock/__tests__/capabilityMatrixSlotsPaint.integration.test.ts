import assert from "node:assert/strict";
import test from "node:test";
/** Checked Capability Matrix painted SVG spans and twelve-instance coverage. */
import { propNotEq } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralCaptionFixtures as fixtures } from "./GeneralCaptionFixtures";
import { GeneralFitTextFixtures } from "./GeneralFitTextFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";

const preset = "capability-matrix";

test("capability matrix checked paint matches Node preflight across admitted fixtures and poses", () => {
  stockContracts[preset].fixtures
    .filter(propNotEq("id", "dense"))
    .forEach((fixture) => {
      ["figtreeStudio", "inter", "jetbrainsMono"]
        .filter((font) => {
          return !(
            fixture.id === "changed" &&
            (font === "inter" || font === "jetbrainsMono")
          );
        })
        .forEach((font) => {
          const source = getChartSource(font);
          const report = fixtures.report(preset, fixture.input, source);
          assert.equal(
            report.ok,
            true,
            `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
          );
          const slotIds = Object.keys(report.layouts).sort();
          [0, 18, 36, 96, 108, 150, 179].forEach((frame) => {
            const markup = fixtures.render(
              preset,
              fixture.input,
              source,
              frame,
            );
            const paintedIds = [
              ...markup.matchAll(/<text[^>]*data-text-slot="([^"]+)"/g),
            ]
              .map((match) => {
                return match[1];
              })
              .sort();
            assert.deepEqual(
              paintedIds,
              slotIds,
              `${fixture.id}/${font}/frame-${frame}`,
            );
            slotIds.forEach((id) => {
              assertGeospatialSlotPaint(report.layouts[id], markup);
            });
          });
        });
    });
});

test("capability matrix normalizes whitespace and hard breaks across all twelve primary face instances", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    caption: "Kit\n  comparison",
    options: [
      { id: "pocket", label: "Pocket\tkit" },
      { id: "desk", label: "Desk\n  kit" },
    ],
    capabilities: base.capabilities.map((row, index) => {
      return index === 2
        ? {
            ...row,
            label: "Refill\tpack",
            cells: row.cells.map((cell) => {
              return { ...cell, note: "On\n  request" };
            }),
          }
        : row;
    }),
    stateLabels: {
      included: "In\tkit",
      absent: "Not\nhere",
      conditional: "Ask\tfirst",
      unknown: "Open\nitem",
    },
  };
  ["figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
    ["400", "500", "600", "700"].forEach((weight) => {
      const source = GeneralFitTextFixtures.source(font, weight, 0.04);
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      const caption = report.layouts.caption;
      assert.ok(caption.profile === "generic");
      assert.equal(caption.style.font.fontId, font);
      assert.equal(caption.style.font.weight, Number(weight));
      assert.equal(caption.layout.lines[0].text, "KIT COMPARISON");
      const markup = fixtures.render(preset, input, source, 150);
      Object.keys(report.layouts).forEach((id) => {
        assertGeospatialSlotPaint(report.layouts[id], markup);
      });
    });
  });
});
