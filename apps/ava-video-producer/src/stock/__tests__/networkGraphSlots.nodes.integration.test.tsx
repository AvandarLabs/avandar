import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { parseStockInput } from "../contracts/parseStockInput/parseStockInput";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { networkGraphInputSchema } from "../presets/NetworkGraph/NetworkGraph.schema";
import { stockContracts } from "../registry/stockContracts";
import { StockGraphic } from "../StockGraphic/StockGraphic";
import { stockRenderers } from "../registry/stockRenderers/stockRenderers";
import {
  NETWORK_GRAPH_CANVAS,
  NETWORK_GRAPH_INPUT,
  createNetworkGraphSource,
  getNetworkGraphReport,
  renderNetworkGraph,
} from "./networkGraphSlots.fixtures";
import type {
  SingleLineTextSlot,
  StockTextLayout,
} from "../contracts/stockTextLayout/stockTextLayout.types";

function _assertNodeSlotSpans(
  slotId: string,
  measured: StockTextLayout,
  markup: string,
): void {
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
  const textMatch = markup.match(
    new RegExp(`<text[^>]*data-text-slot="${slotPattern}"[^>]*>(.*?)</text>`),
  );
  assert.ok(textMatch, slotId);
  const spans = [
    ...textMatch[1].matchAll(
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
}

test("explicit curated validation accepts wide W copy rejected by standalone classic geometry", () => {
  assert.equal(
    networkGraphInputSchema.safeParse(NETWORK_GRAPH_INPUT).success,
    false,
  );
  assert.throws(() => {
    return parseStockInput({
      preset: "network-graph",
      rawInput: NETWORK_GRAPH_INPUT,
    });
  }, /nodes.0.label/);
  const parsed = parseStockInput({
    preset: "network-graph",
    rawInput: NETWORK_GRAPH_INPUT,
    theme: makeResolvedVideoThemeFromSource(createNetworkGraphSource()),
  });
  assert.deepEqual(parsed, NETWORK_GRAPH_INPUT);
  assert.equal(getNetworkGraphReport().ok, true);
  assert.match(renderNetworkGraph(), /aria-label="WWWWWWWWW"/);
});

test("report and SVG share stable slot ids and actual baseline geometry", () => {
  const report = getNetworkGraphReport();
  assert.equal(report.ok, true);
  assert.deepEqual(Object.keys(report.layouts), [
    "header.relationshipNetwork",
    "header.nodeCount",
    "nodes.0.label",
    "nodes.0.detail",
    "nodes.1.label",
  ]);
  const markup = renderNetworkGraph();
  Object.entries(report.layouts)
    .filter(([slotId]) => {
      return slotId.startsWith("nodes.");
    })
    .forEach(([slotId, measured]) => {
      _assertNodeSlotSpans(slotId, measured, markup);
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
  const source = createNetworkGraphSource(["wide"]);
  const report = getNetworkGraphReport(NETWORK_GRAPH_INPUT, source);
  assert.equal(report.ok, false);
  assert.equal(report.issues[0].slotId, "nodes.0.label");
  assert.deepEqual(report.issues[0].fieldPath, ["nodes", 0, "label"]);
  assert.equal(report.issues[0].availableWidth, 150);
  assert.ok((report.issues[0].requiredWidth ?? 0) > 150);
  assert.throws(() => {
    return renderToStaticMarkup(
      <VideoThemeProvider source={source} element="none">
        <StockGraphic
          preset="network-graph"
          schemaVersion={1}
          input={NETWORK_GRAPH_INPUT}
          frame={120}
        />
      </VideoThemeProvider>,
    );
  }, /nodes.0.label.*word-overflow/);
  assert.throws(() => {
    return renderNetworkGraph(NETWORK_GRAPH_INPUT, source);
  }, /nodes.0.label.*word-overflow/);
});

test("the themed structural boundary preserves length, single-line, partial and graph constraints", () => {
  const theme = makeResolvedVideoThemeFromSource(createNetworkGraphSource());
  const invalid: unknown[] = [
    {},
    { ...NETWORK_GRAPH_INPUT, nodes: [NETWORK_GRAPH_INPUT.nodes[0]] },
    { ...NETWORK_GRAPH_INPUT, edges: [[0, 0]] },
    { ...NETWORK_GRAPH_INPUT, edges: [[0, 2]] },
    { ...NETWORK_GRAPH_INPUT, extra: true },
  ];
  ["W".repeat(13), "bad\nlabel", "bad\tlabel", ""].forEach((label) => {
    invalid.push({
      ...NETWORK_GRAPH_INPUT,
      nodes: [
        { ...NETWORK_GRAPH_INPUT.nodes[0], label },
        NETWORK_GRAPH_INPUT.nodes[1],
      ],
    });
  });
  invalid.push({
    ...NETWORK_GRAPH_INPUT,
    nodes: [
      { ...NETWORK_GRAPH_INPUT.nodes[0], detail: "x".repeat(25) },
      NETWORK_GRAPH_INPUT.nodes[1],
    ],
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
    return renderToStaticMarkup(
      <VideoThemeProvider source={createNetworkGraphSource()} element="none">
        <StockGraphic
          preset="bar-race"
          schemaVersion={1}
          input={rawInput}
          frame={120}
        />
      </VideoThemeProvider>,
    );
  }, /bars.0.label/);
});

test("two-argument renderer calls retain classic rejection", () => {
  assert.throws(() => {
    return stockRenderers["network-graph"](
      { frame: 120, accent: "#ff0000", id: "fixture" },
      NETWORK_GRAPH_INPUT,
    );
  }, /nodes.0.label/);
});

test("registered slot producers reject structurally invalid raw input before geometry", () => {
  const capability = stockContracts["network-graph"].textLayout;
  assert.ok(capability);
  const theme = makeResolvedVideoThemeFromSource(createNetworkGraphSource());
  assert.throws(() => {
    return capability.getSlots({
      input: {},
      theme,
      canvas: NETWORK_GRAPH_CANVAS,
    });
  });
  assert.throws(() => {
    return capability.getSlots({
      input: { ...NETWORK_GRAPH_INPUT, edges: [[0, 2]] },
      theme,
      canvas: NETWORK_GRAPH_CANVAS,
    });
  });
  assert.equal(
    capability.getSlots({
      input: NETWORK_GRAPH_INPUT,
      theme,
      canvas: NETWORK_GRAPH_CANVAS,
    }).length,
    5,
  );
});

test("classic validation keeps the Arial detail reference while painting Courier", () => {
  const input = {
    ...NETWORK_GRAPH_INPUT,
    nodes: [
      {
        ...NETWORK_GRAPH_INPUT.nodes[0],
        label: "West",
        detail: "i".repeat(24),
      },
      NETWORK_GRAPH_INPUT.nodes[1],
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
  const report = getNetworkGraphReport(input, source);
  assert.equal(report.ok, true);
  const detail = report.layouts["nodes.0.detail"];
  assert.equal(detail.slot.role.fontId, "courier");
  assert.equal(detail.style.fontSize, 12);
  assert.equal(detail.width, 96);
  assert.match(
    renderNetworkGraph(input, source),
    /font-family="&#x27;Courier New&#x27;, monospace"[^>]*>iiiiiiiiiiiiiiiiiiiiiiii<\/text>/,
  );
  const generic = getNetworkGraphReport(input);
  assert.equal(generic.ok, false);
  assert.equal(generic.issues[0].slotId, "nodes.0.detail");
  assert.equal(generic.issues[0].reason, "word-overflow");
});

test("malformed classic measurement references return structured input issues", () => {
  const slot = getNetworkGraphReport().layouts["nodes.0.label"].slot;
  [
    null,
    "arial",
    { fontId: "unknown", fontSize: 18 },
    { fontId: "arial", fontSize: NaN },
    { fontId: "arial", fontSize: Infinity },
    { fontId: "arial", fontSize: 0 },
    { fontId: "arial", fontSize: -1 },
  ].forEach((classicReference) => {
    // Deliberately passes malformed classicReference payloads to runtime guard.
    const malformedSlot = {
      ...slot,
      classicReference,
    } as unknown as SingleLineTextSlot;
    const result = getStockTextLayoutFromSlot(malformedSlot);
    assert.equal(result.ok, false);
    assert.ok(!result.ok);
    assert.equal(result.issues[0].reason, "invalid-input");
    assert.equal(result.issues[0].field, "classicReference");
  });
});

test("component radius and label offset overrides reach both report and SVG", () => {
  const source = createNetworkGraphSource(["positioned"]);
  const report = getNetworkGraphReport(NETWORK_GRAPH_INPUT, source);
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
  const markup = renderNetworkGraph(NETWORK_GRAPH_INPUT, source);
  [277, 300, 366].forEach((baseline) => {
    assert.ok(markup.includes(`y="${baseline}"`));
  });
  assert.match(markup, /cx="200" cy="200" r="42"/);
  assert.match(markup, /cx="600" cy="300" r="31"/);
});

test("migrated raw labels retain transformed source groups and actual fallback weights", () => {
  const detail = getNetworkGraphReport().layouts["nodes.0.detail"];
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
  const markup = renderNetworkGraph();
  assert.match(markup, /font-weight="700" letter-spacing="0">É<\/tspan>/);
  assert.match(markup, /font-weight="400" letter-spacing="0">✓<\/tspan>/);
  assert.match(markup, /aria-label="éß→✓"/);
});

test("generic geometry ignores a valid frozen measurement reference", () => {
  const slot = getNetworkGraphReport().layouts["nodes.0.label"].slot;
  assert.ok(slot.policy === "single-line");
  const measured = getStockTextLayoutFromSlot({
    ...slot,
    classicReference: { fontId: "courier" as const, fontSize: 200 },
  });
  assert.ok(measured.ok);
  assert.equal(measured.value.slot.role.fontWeight, 700);
  assert.equal(measured.value.style.fontSize, 18);
  assert.equal(
    measured.value.width,
    getNetworkGraphReport().layouts["nodes.0.label"].width,
  );
});
