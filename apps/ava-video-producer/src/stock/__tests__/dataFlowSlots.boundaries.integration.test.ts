import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import {
  PRESETS,
  getDataFlowSource as _source,
  getDataFlowReport as _report,
  renderDataFlow as _render,
  getDataFlowBoundaryInput as _input,
} from "./dataFlowSlots.fixtures";

(
  [
    ["source-merge", "W", 7, "sources.0.name"],
    ["data-pipeline", "W", 8, "stages.0.label"],
    ["schema-mapping", "W", 12, "sourceLabel"],
    ["packet-stream", "Ŵ", 10, "lanes.0.label"],
    ["event-bus", "W", 6, "producers.0"],
  ] as const
).forEach(([preset, character, count, slotId]) => {
  test(`${preset} accepts narrower real ink beyond classic limits and rejects a wider face`, () => {
    const input = _input(preset, character.repeat(count));
    assert.equal(
      stockContracts[preset].inputSchema.safeParse(input).success,
      false,
    );
    assert.equal(_report(preset, input, _source("jetbrainsMono")).ok, true);
    assert.doesNotThrow(() => {
      return _render(preset, input, _source("jetbrainsMono"));
    });
    const report = _report(preset, input, _source("inter"));
    assert.equal(report.ok, false);
    assert.equal(report.issues[0].slotId, slotId);
    assert.equal(report.issues[0].reason, "word-overflow");
    assert.throws(() => {
      return _render(preset, input, _source("inter"));
    }, /word-overflow/);
  });
  test(`${preset} rejects legacy-only script with the authored field identity`, () => {
    const input = _input(preset, "אב");
    assert.equal(
      stockContracts[preset].inputSchema.safeParse(input).success,
      true,
    );
    const report = _report(preset, input);
    assert.equal(report.ok, false);
    assert.equal(report.issues[0].slotId, slotId);
    assert.match(report.issues[0].reason, /unsupported/);
  });
});
(
  [
    ["source-merge", "itemLabel", "sources.0.name"],
    ["data-pipeline", "cardTitle", "stages.0.label"],
    ["schema-mapping", "panelTitle", "sourceLabel"],
    ["packet-stream", "field", "lanes.0.label"],
    ["event-bus", "itemLabel", "producers.0"],
  ] as const
).forEach(([preset, role, slotId]) => {
  test(`${preset} scoped role changes fail with the same preflight and drawing identity`, () => {
    const source = getScopedVideoThemeSource({
      outer: _source(),
      inner: {
        patches: [
          {
            fontSizes: { oversize: "12.5rem", md: "200px" },
            other: {
              video: {
                semantic: {
                  text: {
                    graphic: { [role]: { size: "$fontSizes.oversize" } },
                  },
                },
              },
            },
          },
        ],
      },
    });
    const report = _report(preset, stockContracts[preset].defaultInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return issue.slotId === slotId;
      }),
    );
    assert.throws(
      () => {
        return _render(preset, stockContracts[preset].defaultInput, source);
      },
      new RegExp(slotId.replaceAll(".", "\\.")),
    );
  });
});
PRESETS.forEach((preset) => {
  test(`${preset} honestly rejects JetBrains at the unchanged classic 1.3 line height`, () => {
    const report = _report(
      preset,
      stockContracts[preset].defaultInput,
      _source("jetbrainsMono", 1.3),
    );
    assert.equal(report.ok, false);
    assert.equal(report.issues[0].reason, "line-overlap");
  });
  test(`${preset} retains painted labels when its shape-only switches are disabled`, () => {
    const fixture = stockContracts[preset].fixtures.find(
      propEq("id", "changed"),
    );
    assert.ok(fixture);
    const report = _report(preset, fixture.input);
    [0, 60, 179].forEach((frame) => {
      const markup = _render(preset, fixture.input, _source(), frame);
      assert.deepEqual(
        [...markup.matchAll(/data-text-slot="([^"]+)"/g)].map((match) => {
          return match[1];
        }),
        Object.keys(report.layouts),
      );
    });
  });
});

test("destination detail retains transformed source groups, tracking, figures and fallback weight", () => {
  const base = stockContracts["source-merge"].defaultInput;
  const input = {
    ...base,
    destination: { ...base.destination, detail: "éß10→✓" },
  };
  const source = getScopedVideoThemeSource({
    outer: _source("jetbrainsMono"),
    inner: {
      patches: [
        {
          other: {
            video: {
              atomic: {
                fontWeight: { selected: 700 },
                letterSpacing: { selected: 0.02 },
              },
              semantic: {
                text: {
                  graphic: {
                    secondary: {
                      weight: "$atomic.fontWeight.selected",
                      letterSpacing: "$atomic.letterSpacing.selected",
                      transform: "uppercase",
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
  const report = _report("source-merge", input, source);
  assert.equal(report.ok, true);
  const detail = report.layouts["destination.detail"];
  assert.ok(detail.profile === "generic");
  assert.equal(detail.layout.lines[0].text, "ÉSS10→✓");
  assert.equal(detail.style.tracking, detail.slot.fontSize * 0.02);
  const run = detail.layout.lines[0].run;
  assert.equal(run.figures, "tabular");
  assert.deepEqual(
    run.graphemes.slice(0, 3).map(({ start, end }) => {
      return [start, end];
    }),
    [
      [0, 2],
      [2, 3],
      [2, 3],
    ],
  );
  assert.equal(run.graphemes[0].source.weight, 700);
  assert.equal(run.graphemes.at(-1)?.source.weight, 400);
  assert.match(_render("source-merge", input, source), /aria-label="éß10→✓"/);
});
