import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getSketchPathsFromShape } from "../../videoTheme/getSketchPathsFromShape/getSketchPathsFromShape";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { parseStockInput } from "../contracts/parseStockInput/parseStockInput";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { getNetworkGraphHeaderLayout } from "../presets/NetworkGraph/getNetworkGraphHeaderLayout";
import { networkGraphInputSchema } from "../presets/NetworkGraph/NetworkGraph.schema";
import { stockContracts } from "../registry/stockContracts";
import { stockRenderers } from "../registry/stockRenderers/stockRenderers";
import { StockGraphic } from "../StockGraphic/StockGraphic";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { NetworkGraphInput } from "../presets/NetworkGraph/NetworkGraph.schema";

const CANVAS = { width: 960, height: 600 };
const INPUT: NetworkGraphInput = {
  nodes: [
    { x: 200, y: 200, label: "WWWWWWWWW", detail: "e\u0301ß→✓" },
    { x: 600, y: 300, label: "East" },
  ],
  edges: [[0, 1]],
  showPackets: false,
};
function _source(overrideIds: string[] = []): VideoThemeSource {
  return VideoThemeSnapshots.toSource({
    overrideIds,
    snapshot: {
      themeId: "network-slot-test",
      patches: [],
      documents: [
        {
          schemaVersion: 1,
          id: "network-slot-test",
          label: "Network slot test",
          extends: "classic",
          fontSizes: { nodeLabel: "1.125rem" },
          other: {
            video: {
              atomic: {
                fontFamily: { primary: "jetbrainsMono" },
                fontWeight: { custom: 700 },
                letterSpacing: { custom: 0.02 },
              },
              semantic: {
                text: {
                  graphic: {
                    label: {
                      family: "$atomic.fontFamily.primary",
                      size: "$fontSizes.nodeLabel",
                      lineHeight: 1.5,
                      weight: "$atomic.fontWeight.custom",
                      letterSpacing: "$atomic.letterSpacing.custom",
                    },
                    detail: {
                      family: "$atomic.fontFamily.primary",
                      transform: "uppercase",
                      lineHeight: 1.5,
                      weight: "$atomic.fontWeight.custom",
                      letterSpacing: "$atomic.letterSpacing.custom",
                    },
                  },
                },
              },
            },
          },
          overrides: {
            wide: { fontSizes: { nodeLabel: "2.0625rem" } },
            positioned: {
              components: {
                Node: {
                  defaultProps: {
                    radiusXl: 42,
                    radiusSm: 31,
                    labelOffset: 35,
                    detailOffset: 58,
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
function _report(input = INPUT, source = _source()) {
  const capability = stockContracts["network-graph"].textLayout;
  assert.ok(
    capability,
    "NetworkGraph declares paired structural schema and slots",
  );
  const parsed = capability.structuralSchema.parse(input);
  return getTextFitReportFromContent({
    item: "network-graph",
    revision: "edit-9",
    slots: capability.getSlots({
      input: parsed,
      theme: makeResolvedVideoThemeFromSource(source),
      canvas: CANVAS,
    }),
  });
}
function _render(input = INPUT, source = _source()): string {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(StockGraphic, {
        preset: "network-graph",
        frame: 120,
        input,
      }),
    }),
  );
}

test("explicit curated validation accepts wide W copy rejected by standalone classic geometry", () => {
  assert.equal(networkGraphInputSchema.safeParse(INPUT).success, false);
  assert.throws(() => {
    return parseStockInput({ preset: "network-graph", rawInput: INPUT });
  }, /nodes.0.label/);
  const parsed = parseStockInput({
    preset: "network-graph",
    rawInput: INPUT,
    theme: makeResolvedVideoThemeFromSource(_source()),
  });
  assert.deepEqual(parsed, INPUT);
  assert.equal(_report().ok, true);
  assert.match(_render(), /aria-label="WWWWWWWWW"/);
});

test("report and SVG share stable slot ids and actual baseline geometry", () => {
  const report = _report();
  assert.equal(report.ok, true);
  assert.deepEqual(Object.keys(report.layouts), [
    "header.relationshipNetwork",
    "header.nodeCount",
    "nodes.0.label",
    "nodes.0.detail",
    "nodes.1.label",
  ]);
  const markup = _render();
  Object.entries(report.layouts)
    .filter(([slotId]) => {
      return slotId.startsWith("nodes.");
    })
    .forEach(([slotId, measured]) => {
      assert.equal(measured.profile, "generic");
      assert.ok(measured.profile === "generic");
      assert.equal(measured.layout.lines.length, 1);
      assert.deepEqual(
        measured.slot.fieldPath,
        slotId.split(".").map((part) => {
          return /^\d+$/.test(part) ? Number(part) : part;
        }),
      );
      const slotPattern = slotId.replaceAll(".", "\\.");
      const match = markup.match(
        new RegExp(
          `<text[^>]*data-text-slot="${slotPattern}"[^>]*>(.*?)</text>`,
        ),
      );
      assert.ok(match, slotId);
      const spans = [
        ...match[1].matchAll(
          /<tspan x="([^"]+)" y="([^"]+)"[^>]*>(.*?)<\/tspan>/g,
        ),
      ];
      const line = measured.layout.lines[0];
      assert.deepEqual(
        spans.map((span) => {
          return [Number(span[1]), Number(span[2]), span[3]];
        }),
        line.run.graphemes.map((glyph) => {
          return [
            measured.slot.x - line.run.advance / 2 + glyph.x,
            measured.slot.y,
            glyph.text,
          ];
        }),
      );
    });
  assert.deepEqual(
    Object.values(report.layouts)
      .filter(({ slot }) => {
        return slot.slotId.startsWith("nodes.");
      })
      .map(({ slot }) => {
        return [slot.x, slot.y, slot.fontSize, slot.width, slot.anchor];
      }),
    [
      [200, 267, 18, 150, "middle"],
      [200, 288, 12, 170, "middle"],
      [600, 355, 18, 150, "middle"],
    ],
  );
});

test("effective scoped size rejects the same legal input with the same field identity", () => {
  const source = _source(["wide"]);
  const report = _report(INPUT, source);
  assert.equal(report.ok, false);
  assert.equal(report.issues[0].slotId, "nodes.0.label");
  assert.deepEqual(report.issues[0].fieldPath, ["nodes", 0, "label"]);
  assert.equal(report.issues[0].availableWidth, 150);
  assert.ok((report.issues[0].requiredWidth ?? 0) > 150);
  assert.throws(() => {
    return parseStockInput({
      preset: "network-graph",
      rawInput: INPUT,
      theme: makeResolvedVideoThemeFromSource(source),
    });
  }, /nodes.0.label.*word-overflow/);
  assert.throws(() => {
    return _render(INPUT, source);
  }, /nodes.0.label.*word-overflow/);
});

test("the themed structural boundary preserves length, single-line, partial and graph constraints", () => {
  const theme = makeResolvedVideoThemeFromSource(_source());
  const invalid: unknown[] = [
    {},
    { ...INPUT, nodes: [INPUT.nodes[0]] },
    { ...INPUT, edges: [[0, 0]] },
    { ...INPUT, edges: [[0, 2]] },
    { ...INPUT, extra: true },
  ];
  ["W".repeat(13), "bad\nlabel", "bad\tlabel", ""].forEach((label) => {
    invalid.push({
      ...INPUT,
      nodes: [{ ...INPUT.nodes[0], label }, INPUT.nodes[1]],
    });
  });
  invalid.push({
    ...INPUT,
    nodes: [{ ...INPUT.nodes[0], detail: "x".repeat(25) }, INPUT.nodes[1]],
  });
  invalid.forEach((rawInput) => {
    assert.throws(() => {
      return parseStockInput({ preset: "network-graph", rawInput, theme });
    });
  });
});

test("every registered stock preset declares checked slot coverage including bar-race", () => {
  const missing = Object.entries(stockContracts)
    .filter(([, contract]) => {
      return !contract.textLayout;
    })
    .map(([id]) => {
      return id;
    });
  assert.deepEqual(missing, []);
  const rawInput = structuredClone(stockContracts["bar-race"].defaultInput);
  rawInput.bars[0].label = "W".repeat(12);
  assert.throws(() => {
    return parseStockInput({
      preset: "bar-race",
      rawInput,
      theme: makeResolvedVideoThemeFromSource(_source()),
    });
  }, /bars.0.label/);
});

test("two-argument renderer calls retain classic rejection", () => {
  assert.throws(() => {
    return stockRenderers["network-graph"](
      { frame: 120, accent: "#ff0000", id: "fixture" },
      INPUT,
    );
  }, /nodes.0.label/);
});

test("registered slot producers reject structurally invalid raw input before geometry", () => {
  const capability = stockContracts["network-graph"].textLayout;
  assert.ok(capability);
  const theme = makeResolvedVideoThemeFromSource(_source());
  assert.throws(() => {
    return capability.getSlots({ input: {}, theme, canvas: CANVAS });
  });
  assert.throws(() => {
    return capability.getSlots({
      input: { ...INPUT, edges: [[0, 2]] },
      theme,
      canvas: CANVAS,
    });
  });
  assert.equal(
    capability.getSlots({ input: INPUT, theme, canvas: CANVAS }).length,
    5,
  );
});

test("classic validation keeps the Arial detail reference while painting Courier", () => {
  const input = {
    ...INPUT,
    nodes: [
      { ...INPUT.nodes[0], label: "West", detail: "i".repeat(24) },
      INPUT.nodes[1],
    ],
  };
  const source = VideoThemeSnapshots.toSource({
    snapshot: undefined,
    overrideIds: [],
  });
  const theme = makeResolvedVideoThemeFromSource(source);
  assert.equal(networkGraphInputSchema.safeParse(input).success, true);
  assert.deepEqual(
    parseStockInput({ preset: "network-graph", rawInput: input, theme }),
    input,
  );
  const report = _report(input, source);
  assert.equal(report.ok, true);
  const detail = report.layouts["nodes.0.detail"];
  assert.equal(detail.slot.role.fontId, "courier");
  assert.equal(detail.style.fontSize, 12);
  assert.equal(detail.width, 96);
  assert.match(
    _render(input, source),
    /font-family="&#x27;Courier New&#x27;, monospace"[^>]*>iiiiiiiiiiiiiiiiiiiiiiii<\/text>/,
  );
  const generic = _report(input);
  assert.equal(generic.ok, false);
  assert.equal(generic.issues[0].slotId, "nodes.0.detail");
  assert.equal(generic.issues[0].reason, "word-overflow");
});

test("malformed classic measurement references return structured input issues", () => {
  const slot = _report().layouts["nodes.0.label"].slot;
  [
    null,
    "arial",
    { fontId: "unknown", fontSize: 18 },
    { fontId: "arial", fontSize: NaN },
    { fontId: "arial", fontSize: Infinity },
    { fontId: "arial", fontSize: 0 },
    { fontId: "arial", fontSize: -1 },
  ].forEach((classicReference) => {
    const result = getStockTextLayoutFromSlot({
      ...slot,
      classicReference,
    } as unknown as SingleLineTextSlot);
    assert.equal(result.ok, false);
    assert.ok(!result.ok);
    assert.equal(result.issues[0].reason, "invalid-input");
    assert.equal(result.issues[0].field, "classicReference");
  });
});

test("component radius and label offset overrides reach both report and SVG", () => {
  const source = _source(["positioned"]);
  const report = _report(INPUT, source);
  assert.equal(report.ok, true);
  assert.deepEqual(
    Object.values(report.layouts)
      .filter(({ slot }) => {
        return slot.slotId.startsWith("nodes.");
      })
      .map(({ slot }) => {
        return slot.y;
      }),
    [277, 300, 366],
  );
  const markup = _render(INPUT, source);
  [277, 300, 366].forEach((baseline) => {
    assert.ok(markup.includes(`y="${baseline}"`));
  });
  assert.match(markup, /cx="200" cy="200" r="42"/);
  assert.match(markup, /cx="600" cy="300" r="31"/);
});

test("migrated raw labels retain transformed source groups and actual fallback weights", () => {
  const detail = _report().layouts["nodes.0.detail"];
  assert.ok(detail.profile === "generic");
  const run = detail.layout.lines[0].run;
  assert.equal(detail.layout.lines[0].text, "ÉSS→✓");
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
  assert.equal(detail.style.tracking, 0.24);
  const markup = _render();
  assert.match(markup, /font-weight="700" letter-spacing="0">É<\/tspan>/);
  assert.match(markup, /font-weight="400" letter-spacing="0">✓<\/tspan>/);
  assert.match(markup, /aria-label="éß→✓"/);
});

test("generic geometry ignores a valid frozen measurement reference", () => {
  const slot = _report().layouts["nodes.0.label"].slot;
  const measured = getStockTextLayoutFromSlot({
    ...slot,
    classicReference: { fontId: "courier", fontSize: 200 },
  } as SingleLineTextSlot);
  assert.ok(measured.ok);
  assert.equal(measured.value.slot.role.fontWeight, 700);
  assert.equal(measured.value.style.fontSize, 18);
  assert.equal(measured.value.width, _report().layouts["nodes.0.label"].width);
});

function _headerSource() {
  return getScopedVideoThemeSource({
    outer: _source(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: {
                  graphic: {
                    eyebrow: {
                      family: "$atomic.fontFamily.primary",
                      lineHeight: 1.5,
                    },
                    pill: {
                      family: "$atomic.fontFamily.primary",
                      lineHeight: 1.5,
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
test("every painted NetworkGraph text has a declared report slot including its fixed header and formatted count", () => {
  const source = _headerSource();
  const report = _report(INPUT, source);
  assert.equal(report.ok, true);
  assert.deepEqual(Object.keys(report.layouts), [
    "header.relationshipNetwork",
    "header.nodeCount",
    "nodes.0.label",
    "nodes.0.detail",
    "nodes.1.label",
  ]);
  assert.equal(
    report.layouts["header.relationshipNetwork"].slot.text,
    "RELATIONSHIP NETWORK",
  );
  assert.equal(report.layouts["header.nodeCount"].slot.text, "02 NODES");
  const markup = _render(INPUT, source);
  assert.equal([...markup.matchAll(/<text\b/g)].length, 5);
  assert.deepEqual(
    [...markup.matchAll(/data-text-slot="([^"]+)"/g)].map((match) => {
      return match[1];
    }),
    Object.keys(report.layouts),
  );
});

test("generic anchored ink must stay in the actual authored rectangle with stable identity", () => {
  const slot = _report().layouts["nodes.0.label"].slot;
  assert.ok(slot.policy === "single-line");
  const result = getStockTextLayoutFromSlot({
    ...slot,
    availableBounds: { x: 200, y: 200, width: 150, height: 100 },
  });
  assert.equal(result.ok, false);
  assert.ok(!result.ok);
  assert.equal(result.issues[0].slotId, "nodes.0.label");
  assert.equal(result.issues[0].reason, "word-overflow");
  assert.equal(result.issues[0].field, "availableBounds");
});

test("NetworkGraph header clearance ends at the pill's painted outline, not its centerline", () => {
  const report = _report(INPUT, _headerSource());
  const heading = report.layouts["header.relationshipNetwork"].slot;
  const count = report.layouts["header.nodeCount"].slot;
  assert.equal(heading.policy, "single-line");
  assert.equal(count.policy, "single-line");
  assert.ok(heading.policy === "single-line" && count.policy === "single-line");
  assert.ok(heading.availableBounds && count.availableBounds);
  assert.equal(
    heading.availableBounds.x + heading.availableBounds.width,
    count.availableBounds.x - 1,
  );
  assert.deepEqual(heading.fieldPath, ["displayCopy", "relationshipNetwork"]);
  assert.deepEqual(count.fieldPath, ["nodes"]);
  assert.equal(count.role.fontVariantNumeric, "tabular-nums");
  assert.equal(report.layouts["header.nodeCount"].profile, "generic");
  const layout = report.layouts["header.nodeCount"];
  assert.ok(layout.profile === "generic");
  assert.equal(layout.layout.lines[0].run.figures, "tabular");
});

for (const role of ["eyebrow", "pill"] as const) {
  test(`NetworkGraph ${role} overflow fails preflight and SVG with its own header identity`, () => {
    const source = getScopedVideoThemeSource({
      outer: _headerSource(),
      inner: {
        patches: [
          {
            fontSizes: { hugeHeader: "12.5rem" },
            other: {
              video: {
                semantic: {
                  text: {
                    graphic: { [role]: { size: "$fontSizes.hugeHeader" } },
                  },
                },
              },
            },
          },
        ],
      },
    });
    const report = _report(INPUT, source);
    assert.equal(report.ok, false);
    const slotId =
      role === "pill" ? "header.nodeCount" : "header.relationshipNetwork";
    assert.ok(
      report.issues.some((issue) => {
        return issue.slotId === slotId && issue.reason === "word-overflow";
      }),
    );
    const pattern = new RegExp(
      `${slotId.replaceAll(".", "\\.")}.*word-overflow`,
    );
    assert.throws(() => {
      return parseStockInput({
        preset: "network-graph",
        rawInput: INPUT,
        theme: makeResolvedVideoThemeFromSource(source),
      });
    }, pattern);
    assert.throws(() => {
      return _render(INPUT, source);
    }, pattern);
  });
}

test("all shipped NetworkGraph fixtures report every painted header/node string and share SVG positions", () => {
  const source = _headerSource();
  for (const fixture of stockContracts["network-graph"].fixtures) {
    const report = _report(fixture.input, source);
    assert.equal(report.ok, true, fixture.id);
    const markup = _render(fixture.input, source);
    assert.equal(
      Object.keys(report.layouts).length,
      [...markup.matchAll(/<text\b/g)].length,
    );
    for (const [slotId, measured] of Object.entries(report.layouts)) {
      assert.ok(measured.profile === "generic");
      const match = markup.match(
        new RegExp(
          `<text[^>]*data-text-slot="${slotId.replaceAll(".", "\\.")}"[^>]*>(.*?)</text>`,
        ),
      );
      assert.ok(match, slotId);
      const run = measured.layout.lines[0].run;
      const offset = measured.slot.anchor === "middle" ? run.advance / 2 : 0;
      const spans = [
        ...match[1].matchAll(
          /<tspan x="([^"]+)" y="([^"]+)"[^>]*>(.*?)<\/tspan>/g,
        ),
      ];
      assert.deepEqual(
        spans.map((span) => {
          return [Number(span[1]), Number(span[2]), span[3]];
        }),
        run.graphemes.map((glyph) => {
          return [
            measured.slot.x - offset + glyph.x,
            measured.slot.y,
            glyph.text,
          ];
        }),
      );
    }
  }
});

function _roughHeaderSource(source = _headerSource()) {
  return getScopedVideoThemeSource({
    outer: source,
    inner: {
      patches: [
        {
          other: {
            video: {
              atomic: {
                roughness: { rough: 2 },
                randomness: { md: 2 },
                bowing: { md: 1 },
                seed: { md: 1 },
              },
              semantic: { sketch: { box: "$sketch.profile.rough" } },
            },
          },
        },
      ],
    },
  });
}

test("rough count-box paint near the heading boundary fails with both stable header identities", () => {
  const source = _roughHeaderSource();
  const report = _report(INPUT, source);
  assert.equal(report.ok, false);
  assert.deepEqual(
    report.issues.map((issue) => {
      return [issue.slotId, issue.reason, issue.field];
    }),
    [
      ["header.relationshipNetwork", "unsupported-geometry", "sketch.box"],
      ["header.nodeCount", "unsupported-geometry", "sketch.box"],
    ],
  );
  assert.throws(() => {
    return _render(INPUT, source);
  }, /header.relationshipNetwork: unsupported-geometry/);
});

test("near-boundary heading accepted by a smooth box cannot be certified against actual rough paths", () => {
  const base = makeResolvedVideoThemeFromSource(_roughHeaderSource());
  const theme = {
    ...base,
    semantic: {
      ...base.semantic,
      layout: {
        ...base.semantic.layout,
        graphic: {
          ...base.semantic.layout.graphic,
          eyebrowOrigin: { x: 790.4, y: 48 },
          margin: 44,
        },
      },
      text: {
        ...base.semantic.text,
        graphic: {
          ...base.semantic.text.graphic,
          eyebrow: {
            ...base.semantic.text.graphic.eyebrow,
            fontSize: 1,
            letterSpacing: 0,
          },
        },
      },
    },
  };
  const header = getNetworkGraphHeaderLayout({
    input: INPUT,
    theme,
    canvas: CANVAS,
  });
  const paths = getSketchPathsFromShape({
    shape: {
      kind: "rect",
      ...header.pill,
      height: theme.components.Pill.height,
    },
    profile: theme.semantic.sketch.box,
    paint: { stroke: "red", strokeWidth: 1, fill: "red" },
  });
  const firstMove = /^M\s*(-?[\d.]+)/.exec(paths[0].d);
  assert.ok(firstMove);
  assert.equal(Number(firstMove[1]), 799.7993794046342);
  // The heading ends at802.4, inside the smooth802.5 boundary.
  // The actual rough fill enters that heading region.
  assert.ok(Number(firstMove[1]) < 802.4 && 802.4 < header.pill.x - 0.5);
  const smoothTheme = {
    ...theme,
    semantic: {
      ...theme.semantic,
      sketch: {
        ...theme.semantic.sketch,
        box: { ...theme.semantic.sketch.box, roughness: 0 },
      },
    },
  };
  const smoothSlot = getNetworkGraphHeaderLayout({
    input: INPUT,
    theme: smoothTheme,
    canvas: CANVAS,
  }).headingSlot;
  assert.equal(getStockTextLayoutFromSlot(smoothSlot).ok, true);
  const roughSlot = getStockTextLayoutFromSlot(header.headingSlot);
  assert.ok(!roughSlot.ok);
  assert.equal(roughSlot.issues[0].reason, "unsupported-geometry");
  assert.equal(roughSlot.issues[0].slotId, "header.relationshipNetwork");
});

test("rough NetworkGraph rejects only generic header roles and retains classic sketch paint", () => {
  const classic = VideoThemeSnapshots.toSource({
    snapshot: undefined,
    overrideIds: [],
  });
  const source = _roughHeaderSource(classic);
  const input = {
    ...INPUT,
    nodes: [{ ...INPUT.nodes[0], label: "West" }, INPUT.nodes[1]],
  };
  assert.equal(_report(input, source).ok, true);
  const markup = _render(input, source);
  assert.match(markup, /data-rough-box="2"/);
  assert.doesNotMatch(markup, /stroke-linejoin:round|data-text-slot=/);
  const mixed = getScopedVideoThemeSource({
    outer: _roughHeaderSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: {
                  graphic: { pill: { family: "$atomic.fontFamily.courier" } },
                },
              },
            },
          },
        },
      ],
    },
  });
  const report = _report(INPUT, mixed);
  assert.deepEqual(
    report.issues.map((issue) => {
      return issue.slotId;
    }),
    ["header.relationshipNetwork"],
  );
});
