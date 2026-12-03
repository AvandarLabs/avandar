import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { parseStockInput } from "../contracts/parseStockInput/parseStockInput";
import { stockContracts } from "../registry/stockContracts";
import {
  PRESETS,
  getNetworkFamilySource as _source,
  getNetworkFamilyReport as _report,
  renderNetworkFamily as _render,
} from "./networkFamilySlots.fixtures";

PRESETS.forEach((preset) => {
  test(`${preset} declares every fixture string with stable report and SVG identities`, () => {
    ["figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
      stockContracts[preset].fixtures.forEach((fixture) => {
        const source = _source(font);
        const report = _report(preset, fixture.input, source);
        assert.equal(
          report.ok,
          true,
          `${font}/${fixture.id}: ${JSON.stringify(report.issues)}`,
        );
        const markup = _render(preset, fixture.input, source);
        assert.deepEqual(
          [...markup.matchAll(/data-text-slot="([^"]+)"/g)].map((match) => {
            return match[1];
          }),
          Object.keys(report.layouts),
        );
        assert.equal(
          [...markup.matchAll(/<text\b/g)].length,
          Object.keys(report.layouts).length,
        );
        assert.deepEqual(
          parseStockInput({
            preset,
            rawInput: fixture.input,
            theme: makeResolvedVideoThemeFromSource(source),
          }),
          fixture.input,
        );
      });
    });
  });
  test(`${preset} checked capability rejects partial input before layout`, () => {
    assert.throws(() => {
      return _report(preset, {});
    });
  });
});

test("classic explicit themes retain every shipped fixture and its historical measurement references", () => {
  const source = VideoThemeSnapshots.toSource({
    snapshot: undefined,
    overrideIds: [],
  });
  PRESETS.forEach((preset) => {
    stockContracts[preset].fixtures.forEach((fixture) => {
      assert.equal(
        _report(preset, fixture.input, source).ok,
        true,
        `${preset}/${fixture.id}`,
      );
      assert.doesNotThrow(() => {
        return _render(preset, fixture.input, source);
      });
    });
  });
});
