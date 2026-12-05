import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { parseStockInput } from "../contracts/parseStockInput/parseStockInput";
import { stockContracts } from "../registry/stockContracts";
import {
  PRESETS,
  getDataFlowSource as _source,
  getDataFlowReport as _report,
  renderDataFlow as _render,
  getDataFlowExpectedIds as _ids,
  getDataFlowBoundaryInput as _input,
} from "./dataFlowSlots.fixtures";

PRESETS.forEach((preset) => {
  test(`${preset} declares every painted fixture string with matching report and SVG identities`, () => {
    ["figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
      stockContracts[preset].fixtures.forEach((fixture) => {
        const source = _source(font);
        const report = _report(preset, fixture.input, source);
        assert.equal(
          report.ok,
          true,
          `${font}/${fixture.id}: ${JSON.stringify(report.issues)}`,
        );
        const ids = _ids(preset, fixture.input);
        const markup = _render(preset, fixture.input, source);
        assert.deepEqual(Object.keys(report.layouts), ids);
        assert.deepEqual(
          [...markup.matchAll(/data-text-slot="([^"]+)"/g)].map((match) => {
            return match[1];
          }),
          ids,
        );
        assert.equal([...markup.matchAll(/<text\b/g)].length, ids.length);
      });
    });
  });
});

PRESETS.forEach((preset) => {
  test(`${preset} rejects partial, extra and overlength content before slot production`, () => {
    const capability = stockContracts[preset].textLayout;
    assert.ok(capability);
    [
      ...["", "bad\nlabel", "bad\tlabel", "W".repeat(53)].map((label) => {
        return _input(preset, label);
      }),
      {},
      { ...stockContracts[preset].defaultInput, extra: true },
      null,
    ].forEach((input) => {
      assert.equal(capability.structuralSchema.safeParse(input).success, false);
      assert.throws(() => {
        return _report(preset, input);
      });
    });
    const theme = makeResolvedVideoThemeFromSource(_source());
    assert.deepEqual(
      parseStockInput({ preset, theme }),
      stockContracts[preset].defaultInput,
    );
  });
});

test("every explicit classic fixture preserves its complete inventory and independent omitted input", () => {
  const source = VideoThemeSnapshots.toSource({
    snapshot: undefined,
    overrideIds: [],
  });
  PRESETS.forEach((preset) => {
    stockContracts[preset].fixtures.forEach((fixture) => {
      const report = _report(preset, fixture.input, source);
      assert.equal(
        report.ok,
        true,
        `${preset}/${fixture.id}: ${JSON.stringify(report.issues)}`,
      );
      assert.deepEqual(
        Object.keys(report.layouts),
        _ids(preset, fixture.input),
      );
      assert.doesNotThrow(() => {
        return _render(preset, fixture.input, source);
      });
    });
    assert.notEqual(parseStockInput({ preset }), parseStockInput({ preset }));
  });
});

test("all fourteen declared classic budgets retain exact frozen fonts, sizes and widths", () => {
  const rows: Array<{
    preset: string;
    paths: string[];
    mono: boolean;
    fontSize: number;
    width: number;
  }> = JSON.parse(
    readFileSync(
      new URL(
        "../../../tests/fixtures/legacyTextBudgets.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const source = VideoThemeSnapshots.toSource({
    snapshot: undefined,
    overrideIds: [],
  });
  const checked = PRESETS.flatMap((preset) => {
    const report = _report(preset, stockContracts[preset].defaultInput, source);
    const candidates = rows.filter((row) => {
      return row.preset === preset;
    });
    candidates.forEach((row) => {
      _assertBudgetRow(report, row);
    });
    return candidates;
  });
  assert.equal(checked.length, 14);
});

function _assertBudgetRow(
  report: ReturnType<typeof _report>,
  row: Readonly<{
    preset: string;
    paths: string[];
    fontSize: number;
    mono: boolean;
    width: number;
  }>,
): void {
  const matching = Object.values(report.layouts).filter(({ slot }) => {
    return (
      slot.policy === "single-line" &&
      slot.classicReference !== undefined &&
      row.paths.includes(
        slot.fieldPath
          .map((part) => {
            return typeof part === "number" ? "*" : part;
          })
          .join("."),
      )
    );
  });
  assert.ok(matching.length > 0, `${row.preset}/${row.paths.join(",")}`);
  matching.forEach(({ slot }) => {
    assert.equal(slot.policy, "single-line");
    if (slot.policy === "single-line") {
      assert.deepEqual(slot.classicReference, {
        fontId: row.mono ? "courier" : "arial",
        fontSize: row.fontSize,
      });
      assert.equal(slot.width, row.width);
    }
  });
}
