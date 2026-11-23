import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";

for (const preset of [
  "dot-matrix",
  "stagger-cards",
  "word-reveal",
  "status-cycle",
] as const) {
  test(`${preset} registers complete checked typography`, () => {
    assert.ok(stockContracts[preset].textLayout);
  });
}

import {
  INTERFACE_PRESETS,
  getInterfaceSource,
  getInterfaceReport,
  getInterfaceExpectedIds,
  renderInterface,
} from "./interfaceSlots.fixtures";

for (const preset of INTERFACE_PRESETS) {
  test(`${preset} fixtures share pure report and every painted identity`, () => {
    for (const font of ["arial", "figtreeStudio", "inter", "jetbrainsMono"]) {
      const source = getInterfaceSource(font);
      for (const fixture of stockContracts[preset].fixtures) {
        const report = getInterfaceReport(preset, fixture.input, source);
        if (
          preset === "word-reveal" &&
          font !== "arial" &&
          font !== "figtreeStudio"
        ) {
          assert.equal(report.ok, false);
          assert.ok(
            report.issues.some((issue) => {
              return issue.slotId === "words.1.word";
            }),
          );
          continue;
        }
        if (
          preset === "status-cycle" &&
          ["inter", "jetbrainsMono"].includes(font) &&
          fixture.id !== "changed"
        ) {
          assert.equal(report.ok, false);
          assert.ok(
            report.issues.some((issue) => {
              return issue.slotId === "states.1.timeline";
            }),
          );
          continue;
        }
        assert.equal(
          report.ok,
          true,
          `${font}/${fixture.id}: ${JSON.stringify(report.issues)}`,
        );
        assert.deepEqual(
          Object.keys(report.layouts),
          getInterfaceExpectedIds(preset, fixture.input, font),
        );
        const markup = renderInterface(preset, fixture.input, source);
        if (font !== "arial") {
          const ids = [...markup.matchAll(/data-text-slot="([^"]+)"/g)].map(
            (match) => {
              return match[1];
            },
          );
          assert.equal([...markup.matchAll(/<text\b/g)].length, ids.length);
          const expected = Object.keys(report.layouts).filter((id) => {
            return (
              preset !== "dot-matrix" ||
              !id.startsWith("groups.") ||
              stockContracts["dot-matrix"].inputSchema.parse(fixture.input)
                .showLegend
            );
          });
          assert.deepEqual(ids.sort(), expected.sort());
        }
      }
    }
  });
}
