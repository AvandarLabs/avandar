import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { stockContracts } from "../registry/stockContracts";
import {
  PRESETS,
  getNetworkFamilySource as _source,
  getNetworkFamilyReport as _report,
  renderNetworkFamily as _render,
} from "./networkFamilySlots.fixtures";

function _boundaryInput(preset: (typeof PRESETS)[number], label: string) {
  if (preset === "node-traversal") {
    const input = stockContracts[preset].defaultInput;
    return {
      ...input,
      showRouteLabel: false,
      nodes: input.nodes.map((node, index) => {
        return index === 0 ? { ...node, label } : node;
      }),
    };
  }
  if (preset === "radial-network") {
    return {
      ...stockContracts[preset].defaultInput,
      hub: { label, detail: "HUB" },
    };
  }
  if (preset === "plexus-field") {
    return { ...stockContracts[preset].defaultInput, heading: label };
  }
  const input = stockContracts[preset].defaultInput;
  return {
    ...input,
    bodies: input.bodies.map((body, index) => {
      return index === 0 ? { ...body, label } : body;
    }),
  };
}
(
  [
    ["node-traversal", 9, "nodes.0.label"],
    ["radial-network", 6, "hub.label"],
    ["plexus-field", 52, "heading"],
    ["orbital-system", 10, "bodies.0.label"],
  ] as const
).forEach(([preset, count, slotId]) => {
  test(`${preset} accepts a narrower actual face past classic limits and rejects wider ink`, () => {
    const input = _boundaryInput(preset, "W".repeat(count));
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
  test(`${preset} rejects legacy-only complex script with stable input identity`, () => {
    const input = _boundaryInput(preset, "אב");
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

PRESETS.forEach((preset) => {
  test(`${preset} scoped role size fails before rendering with its original field identity`, () => {
    const role =
      preset === "node-traversal"
        ? "label"
        : preset === "radial-network"
          ? "title"
          : preset === "plexus-field"
            ? "heading"
            : "data";
    const source = getScopedVideoThemeSource({
      outer: _source(),
      inner: {
        patches: [
          {
            fontSizes: { oversize: "12.5rem" },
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
        return (
          issue.tokenPath === `text.graphic.${role}` &&
          issue.reason === "word-overflow"
        );
      }),
    );
    assert.throws(() => {
      return _render(preset, stockContracts[preset].defaultInput, source);
    }, /word-overflow/);
  });
});

(
  [
    ["node-traversal", "detail", 20, "nodes.0.detail"],
    ["radial-network", "detail", 15, "hub.detail"],
    ["radial-network", "spoke", 9, "spokes.0"],
  ] as const
).forEach(([preset, field, count, slotId]) => {
  test(`${slotId} uses its effective face beyond its old Arial budget`, () => {
    const text = "W".repeat(count);
    const input =
      preset === "node-traversal"
        ? {
            ...stockContracts[preset].defaultInput,
            showRouteLabel: false,
            nodes: stockContracts[preset].defaultInput.nodes.map(
              (node, index) => {
                return index === 0 ? { ...node, detail: text } : node;
              },
            ),
          }
        : field === "spoke"
          ? { ...stockContracts[preset].defaultInput, spokes: [text] }
          : {
              ...stockContracts[preset].defaultInput,
              hub: { label: "Hub", detail: text },
            };
    assert.equal(
      stockContracts[preset].inputSchema.safeParse(input).success,
      false,
    );
    assert.equal(_report(preset, input, _source("jetbrainsMono")).ok, true);
    const wider = _report(preset, input, _source("inter"));
    assert.ok(
      wider.issues.some((issue) => {
        return issue.slotId === slotId && issue.reason === "word-overflow";
      }),
    );
  });
});

PRESETS.forEach((preset) => {
  test(`${preset} structural schema retains exact character and collection semantics`, () => {
    ["", "bad\nlabel", "bad\tlabel", "W".repeat(53)].forEach((label) => {
      assert.throws(() => {
        return _report(preset, _boundaryInput(preset, label));
      });
    });
    const input = stockContracts[preset].defaultInput;
    [{ ...input, extra: true }, {}, ..._getInvalidCollections(preset)].forEach(
      (rawInput) => {
        assert.throws(() => {
          return _report(preset, rawInput);
        });
      },
    );
  });
});

test("traversal classic details retain their Arial reference while generic measures the painted face", () => {
  const base = stockContracts["node-traversal"].defaultInput;
  const input = {
    ...base,
    showRouteLabel: false,
    nodes: base.nodes.map((node, index) => {
      return index === 0 ? { ...node, detail: "i".repeat(24) } : node;
    }),
  };
  const source = VideoThemeSnapshots.toSource({
    snapshot: undefined,
    overrideIds: [],
  });
  const report = _report("node-traversal", input, source);
  assert.equal(report.ok, true);
  const detail = report.layouts["nodes.0.detail"];
  assert.equal(detail.slot.role.fontId, "courier");
  assert.equal(detail.width, 96);
  assert.equal(
    _report("node-traversal", input, _source("jetbrainsMono")).issues[0].slotId,
    "nodes.0.detail",
  );
});

test("traversal details retain transformed groups, tracking, tabular figures and symbol fallback", () => {
  const base = stockContracts["node-traversal"].defaultInput;
  const input = {
    ...base,
    showRouteLabel: false,
    nodes: base.nodes.map((node, index) => {
      return index === 0 ? { ...node, detail: "éß10→✓" } : node;
    }),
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
                    detail: {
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
  const report = _report("node-traversal", input, source);
  assert.equal(report.ok, true);
  const detail = report.layouts["nodes.0.detail"];
  assert.ok(detail.profile === "generic");
  assert.equal(detail.layout.lines[0].text, "ÉSS10→✓");
  assert.equal(detail.style.tracking, 0.24);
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
  assert.match(_render("node-traversal", input, source), /aria-label="éß10→✓"/);
});

function _getNodeTraversalInvalidCollections() {
  const input = stockContracts["node-traversal"].defaultInput;
  return [
    { ...input, nodes: [] },
    {
      ...input,
      nodes: Array.from({ length: 8 }, () => {
        return input.nodes[0];
      }),
    },
    { ...input, edges: [[0, 0]] },
    { ...input, edges: [[0, 6]] },
    { ...input, route: [6, 0] },
  ];
}

function _getRadialNetworkInvalidCollections() {
  const input = stockContracts["radial-network"].defaultInput;
  return [
    { ...input, spokes: [] },
    {
      ...input,
      spokes: Array.from({ length: 9 }, () => {
        return "Node";
      }),
    },
  ];
}

function _getOrbitalSystemInvalidCollections() {
  const input = stockContracts["orbital-system"].defaultInput;
  return [
    { ...input, bodies: [] },
    {
      ...input,
      bodies: Array.from({ length: 4 }, () => {
        return input.bodies[0];
      }),
    },
  ];
}

function _getInvalidCollections(preset: (typeof PRESETS)[number]): unknown[] {
  if (preset === "node-traversal") {
    return _getNodeTraversalInvalidCollections();
  }
  if (preset === "radial-network") {
    return _getRadialNetworkInvalidCollections();
  }
  if (preset === "orbital-system") {
    return _getOrbitalSystemInvalidCollections();
  }
  return [0, 65, 1.5].map((particleCount) => {
    return {
      ...stockContracts[preset].defaultInput,
      particleCount,
    };
  });
}
