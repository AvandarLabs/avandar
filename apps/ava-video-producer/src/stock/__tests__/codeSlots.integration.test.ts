import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import {
  CODE_PRESETS,
  getCodeExpectedIds,
  getCodeSource,
  getCodeReport,
  renderCode,
} from "./codeSlots.fixtures";

for (const preset of CODE_PRESETS) {
  test(`${preset} declares every painted fixture string with matching report and SVG identities`, () => {
    for (const font of ["figtreeStudio", "inter", "jetbrainsMono"]) {
      for (const fixture of stockContracts[preset].fixtures) {
        const source = getCodeSource(font);
        const report = getCodeReport(preset, fixture.input, source);
        assert.equal(
          report.ok,
          true,
          `${font}/${fixture.id}: ${JSON.stringify(report.issues)}`,
        );
        const markup = renderCode(preset, fixture.input, source);
        const ids = [...markup.matchAll(/data-text-slot="([^"]+)"/g)].map(
          (match) => {
            return match[1];
          },
        );
        assert.deepEqual(
          Object.keys(report.layouts),
          getCodeExpectedIds(preset, fixture.input),
        );
        assert.deepEqual(ids, Object.keys(report.layouts));
        assert.equal([...markup.matchAll(/<text\b/g)].length, ids.length);
      }
    }
  });
}
