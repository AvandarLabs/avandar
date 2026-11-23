import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";

for (const preset of ["bar-race", "line-trace", "metric-counter"] as const) {
  test(`${preset} registers complete checked typography`, () => {
    assert.ok(stockContracts[preset].textLayout);
  });
}

import {
  CHART_PRESETS,
  getChartReport,
  getChartSource,
  renderChart,
  getChartExpectedIds,
} from "./chartSlots.fixtures";

for (const preset of CHART_PRESETS) {
  test(`${preset} fixture reports match all painted text identities`, () => {
    for (const font of ["figtreeStudio", "inter", "jetbrainsMono"]) {
      for (const fixture of stockContracts[preset].fixtures) {
        const source = getChartSource(font);
        const report = getChartReport(preset, fixture.input, source);
        assert.equal(
          report.ok,
          true,
          `${font}/${fixture.id}: ${JSON.stringify(report.issues)}`,
        );
        const markup = renderChart(preset, fixture.input, source);
        const ids = [...markup.matchAll(/data-text-slot="([^"]+)"/g)].map(
          (match) => {
            return match[1];
          },
        );
        assert.equal([...markup.matchAll(/<text\b/g)].length, ids.length);
        assert.deepEqual(
          Object.keys(report.layouts),
          getChartExpectedIds(preset, fixture.input),
        );
        const expected = Object.keys(report.layouts).filter((id) => {
          return id !== "displayCopy.periodTransition";
        });
        assert.deepEqual([...ids].sort(), expected.sort());
      }
    }
  });
}
