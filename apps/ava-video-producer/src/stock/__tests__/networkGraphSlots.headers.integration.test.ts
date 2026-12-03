import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { getSketchPathsFromShape } from "../../videoTheme/getSketchPathsFromShape/getSketchPathsFromShape";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { parseStockInput } from "../contracts/parseStockInput/parseStockInput";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getNetworkGraphHeaderLayout } from "../presets/NetworkGraph/getNetworkGraphHeaderLayout";
import { stockContracts } from "../registry/stockContracts";
import {
  NETWORK_GRAPH_CANVAS,
  NETWORK_GRAPH_INPUT,
  createNetworkGraphHeaderSource,
  createNetworkGraphRoughHeaderSource,
  getNetworkGraphReport,
  renderNetworkGraph,
} from "./networkGraphSlots.fixtures";

function _createOversizedHeaderSource(role: "eyebrow" | "pill") {
  return getScopedVideoThemeSource({
    outer: createNetworkGraphHeaderSource(),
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
}

function _createNearBoundaryRoughTheme() {
  const base = makeResolvedVideoThemeFromSource(
    createNetworkGraphRoughHeaderSource(),
  );
  return {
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
}

test("every painted NetworkGraph text has a declared report slot including its fixed header and formatted count", () => {
  const source = createNetworkGraphHeaderSource();
  const report = getNetworkGraphReport(NETWORK_GRAPH_INPUT, source);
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
  const markup = renderNetworkGraph(NETWORK_GRAPH_INPUT, source);
  assert.equal([...markup.matchAll(/<text\b/g)].length, 5);
  assert.deepEqual(
    [...markup.matchAll(/data-text-slot="([^"]+)"/g)].map((entry) => {
      return entry[1];
    }),
    Object.keys(report.layouts),
  );
});

test("generic anchored ink must stay in the actual authored rectangle with stable identity", () => {
  const slot = getNetworkGraphReport().layouts["nodes.0.label"].slot;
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
  const report = getNetworkGraphReport(
    NETWORK_GRAPH_INPUT,
    createNetworkGraphHeaderSource(),
  );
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

(["eyebrow", "pill"] as const).forEach((role) => {
  test(`NetworkGraph ${role} overflow fails preflight and SVG with its own header identity`, () => {
    const source = _createOversizedHeaderSource(role);
    const report = getNetworkGraphReport(NETWORK_GRAPH_INPUT, source);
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
        rawInput: NETWORK_GRAPH_INPUT,
        theme: makeResolvedVideoThemeFromSource(source),
      });
    }, pattern);
    assert.throws(() => {
      return renderNetworkGraph(NETWORK_GRAPH_INPUT, source);
    }, pattern);
  });
});

test("all shipped NetworkGraph fixtures report every painted header/node string and share SVG positions", () => {
  const source = createNetworkGraphHeaderSource();
  stockContracts["network-graph"].fixtures.forEach((fixture) => {
    const report = getNetworkGraphReport(fixture.input, source);
    assert.equal(report.ok, true, fixture.id);
    const markup = renderNetworkGraph(fixture.input, source);
    assert.equal(
      Object.keys(report.layouts).length,
      [...markup.matchAll(/<text\b/g)].length,
    );
    Object.entries(report.layouts).forEach(([slotId, measured]) => {
      assert.ok(measured.profile === "generic");
      const textMatch = markup.match(
        new RegExp(
          `<text[^>]*data-text-slot="${slotId.replaceAll(".", "\\.")}"[^>]*>(.*?)</text>`,
        ),
      );
      assert.ok(textMatch, slotId);
      const run = measured.layout.lines[0].run;
      const offset = measured.slot.anchor === "middle" ? run.advance / 2 : 0;
      const spans = [
        ...textMatch[1].matchAll(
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
    });
  });
});

test("rough count-box paint near the heading boundary fails with both stable header identities", () => {
  const source = createNetworkGraphRoughHeaderSource();
  const report = getNetworkGraphReport(NETWORK_GRAPH_INPUT, source);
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
    return renderNetworkGraph(NETWORK_GRAPH_INPUT, source);
  }, /header.relationshipNetwork: unsupported-geometry/);
});

test("near-boundary heading accepted by a smooth box cannot be certified against actual rough paths", () => {
  const theme = _createNearBoundaryRoughTheme();
  const header = getNetworkGraphHeaderLayout({
    input: NETWORK_GRAPH_INPUT,
    theme,
    canvas: NETWORK_GRAPH_CANVAS,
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
  // The heading ends at 802.4, inside the smooth 802.5 boundary.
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
    input: NETWORK_GRAPH_INPUT,
    theme: smoothTheme,
    canvas: NETWORK_GRAPH_CANVAS,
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
  const source = createNetworkGraphRoughHeaderSource(classic);
  const input = {
    ...NETWORK_GRAPH_INPUT,
    nodes: [
      { ...NETWORK_GRAPH_INPUT.nodes[0], label: "West" },
      NETWORK_GRAPH_INPUT.nodes[1],
    ],
  };
  assert.equal(getNetworkGraphReport(input, source).ok, true);
  const markup = renderNetworkGraph(input, source);
  assert.match(markup, /data-rough-box="2"/);
  assert.doesNotMatch(markup, /stroke-linejoin:round|data-text-slot=/);
  const mixed = getScopedVideoThemeSource({
    outer: createNetworkGraphRoughHeaderSource(),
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
  const report = getNetworkGraphReport(NETWORK_GRAPH_INPUT, mixed);
  assert.deepEqual(report.issues.map(prop("slotId")), [
    "header.relationshipNetwork",
  ]);
});
