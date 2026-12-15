import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { drawStock } from "../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { getRenderedTextFitReport } from "../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import {
  createAccentPatch,
  getIssueSummaries,
  prepareStockFitWitness,
} from "./stockFitDiagnostics.fixtures";
import type { StockRequest } from "../contracts/StockContract.types";
import type { StockFitWitness } from "./stockFitDiagnostics.fixtures";

const OPAQUE = "#ff5500";
const TRANSPARENT = "#ff550000";
const HALF_TRANSPARENT = "#ff550080";
const SOURCE_MERGE_FRAME = 170;
const SETTLED_FRAME = 150;
// The smallest hub rim width that refuses the hub label under Figtree Studio.
const HUB_STROKE_WIDTH = 26;
// Long labels make the route summary a card. At this text baseline the first
// line's ink sits within half a pixel of the card's top edge, so only the
// outline's inset refuses it.
const ROUTE_CARD_TEXT_BASELINE = 8.84;

function _createSourceMergeRequest(): StockRequest {
  const input = structuredClone(stockContracts["source-merge"].defaultInput);
  input.sources = [
    { name: "A", kind: "A", color: "$color.accentAlt" },
    { name: "B", kind: "WWW", color: "$color.positive" },
  ];
  return { preset: "source-merge", input };
}

type SourceMergeWitnessOptions = {
  accent: string;
  themeId?: string;
  chipStrokeAlpha?: number;
  hasStudioPill?: boolean;
};

// A 16px chip outline and a 13px Figtree Studio pill leave the WWW kind
// label no spare room, so the outline's inset alone decides the verdict.
function _createSourceMergeWitness({
  accent,
  themeId = "figtree-studio",
  chipStrokeAlpha = 1,
  hasStudioPill = true,
}: Readonly<SourceMergeWitnessOptions>): StockFitWitness {
  const studioPill = {
    other: {
      video: {
        semantic: {
          text: {
            graphic: {
              pill: { family: "figtreeStudio", size: 13, lineHeight: 1.5 },
            },
          },
        },
      },
    },
  };
  return {
    request: _createSourceMergeRequest(),
    themeId,
    patches: [
      createAccentPatch(accent),
      {
        components: {
          SourceMerge: {
            defaultProps: { chipStrokeWidth: 16, chipStrokeAlpha },
          },
        },
      },
      ...(hasStudioPill ? [studioPill] : []),
    ],
  };
}

function _createRadialHubWitness(accent: string): StockFitWitness {
  return {
    request: { preset: "radial-network" },
    themeId: "figtree-studio",
    patches: [
      createAccentPatch(accent),
      {
        components: {
          RadialNetwork: {
            defaultProps: {
              hubStrokeWidth: HUB_STROKE_WIDTH,
              hubStrokeAlpha: 1,
            },
          },
        },
      },
    ],
  };
}

const BADGE_WITNESSES = [
  {
    request: { preset: "status-cycle" },
    slotId: "displayCopy.exampleState",
    pillSize: 18.4,
  },
  {
    request: { preset: "dot-matrix" },
    slotId: "displayCopy.fictionalData",
    pillSize: 17.2,
  },
] as const satisfies ReadonlyArray<{
  request: StockRequest;
  slotId: string;
  pillSize: number;
}>;

function _createBadgeWitness({
  request,
  pillSize,
  accent,
}: Readonly<{
  request: StockRequest;
  pillSize: number;
  accent: string;
}>): StockFitWitness {
  return {
    request,
    themeId: "figtree-studio",
    patches: [
      createAccentPatch(accent),
      {
        other: {
          video: {
            semantic: { text: { graphic: { pill: { size: pillSize } } } },
          },
        },
      },
    ],
  };
}

function _createRouteCardWitness(accent: string): StockFitWitness {
  const input = structuredClone(stockContracts["node-traversal"].defaultInput);
  input.nodes = input.nodes.map((node, index) => {
    return { ...node, label: `Waypoint ${index}xx` };
  });
  input.route = [0, 1, 3, 4, 6];
  return {
    request: { preset: "node-traversal", input },
    themeId: "figtree-studio",
    patches: [
      createAccentPatch(accent),
      {
        components: {
          Card: { defaultProps: { textBaseline: ROUTE_CARD_TEXT_BASELINE } },
        },
      },
    ],
  };
}

test("a Source Merge chip outline with colour alpha 0 admits the kind label in preflight, at frame 170 and when drawn", () => {
  const witness = _createSourceMergeWitness({ accent: TRANSPARENT });
  const { report, source } = prepareStockFitWitness(witness);
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const atFrame = getRenderedTextFitReport({
    request: witness.request,
    outerSource: source,
    frames: [SOURCE_MERGE_FRAME],
  });
  assert.equal(atFrame.ok, true, JSON.stringify(atFrame.issues));
  assert.doesNotThrow(() => {
    return drawStock(witness.request, source, SOURCE_MERGE_FRAME);
  });
});

(
  [
    ["an opaque", OPAQUE],
    ["a half-transparent", HALF_TRANSPARENT],
  ] as const
).forEach(([label, accent]) => {
  test(`${label} Source Merge chip outline refuses the kind label as word-overflow at sources.1.kind`, () => {
    const witness = _createSourceMergeWitness({ accent });
    const { report, source } = prepareStockFitWitness(witness);
    const summaries = getIssueSummaries(report);
    assert.ok(summaries.length > 0, "the outline refuses the kind label");
    summaries.forEach((summary) => {
      assert.deepEqual(summary, {
        slotId: "sources.1.kind",
        field: "input.sources.1.kind",
        reason: "word-overflow",
      });
    });
    assert.throws(() => {
      return drawStock(witness.request, source, SOURCE_MERGE_FRAME);
    }, /stock-graphic\/sources\.1\.kind: word-overflow/u);
  });
});

test("a Source Merge chip outline at opacity 0 admits the kind label", () => {
  const { report } = prepareStockFitWitness(
    _createSourceMergeWitness({ accent: OPAQUE, chipStrokeAlpha: 0 }),
  );
  assert.equal(report.ok, true, JSON.stringify(report.issues));
});

[OPAQUE, TRANSPARENT].forEach((accent) => {
  test(`Classic admits and draws the Source Merge kind label with chip outline colour ${accent}`, () => {
    const witness = _createSourceMergeWitness({
      accent,
      themeId: "classic",
      hasStudioPill: false,
    });
    const { report, source } = prepareStockFitWitness(witness);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    assert.doesNotThrow(() => {
      return drawStock(witness.request, source, SOURCE_MERGE_FRAME);
    });
  });
});

test("a Radial Network hub rim with colour alpha 0 admits and draws a hub label that needs the rim's room", () => {
  const witness = _createRadialHubWitness(TRANSPARENT);
  const { report, source } = prepareStockFitWitness(witness);
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  assert.doesNotThrow(() => {
    return drawStock(witness.request, source, SETTLED_FRAME);
  });
});

test("an opaque Radial Network hub rim refuses the hub label as word-overflow at hub.label", () => {
  const witness = _createRadialHubWitness(OPAQUE);
  const { report, source } = prepareStockFitWitness(witness);
  const summaries = getIssueSummaries(report);
  assert.ok(summaries.length > 0, "the rim refuses the hub label");
  summaries.forEach((summary) => {
    assert.deepEqual(summary, {
      slotId: "hub.label",
      field: "input.hub.label",
      reason: "word-overflow",
    });
  });
  assert.throws(() => {
    return drawStock(witness.request, source, SETTLED_FRAME);
  }, /stock-graphic\/hub\.label: word-overflow/u);
});

BADGE_WITNESSES.forEach(({ request, slotId, pillSize }) => {
  test(`a ${request.preset} badge outline with colour alpha 0 admits its label at pill size ${pillSize}`, () => {
    const { report } = prepareStockFitWitness(
      _createBadgeWitness({ request, pillSize, accent: TRANSPARENT }),
    );
    assert.equal(report.ok, true, JSON.stringify(report.issues));
  });

  test(`an opaque ${request.preset} badge outline refuses its label as word-overflow at pill size ${pillSize}`, () => {
    const { report } = prepareStockFitWitness(
      _createBadgeWitness({ request, pillSize, accent: OPAQUE }),
    );
    const summaries = getIssueSummaries(report);
    assert.ok(summaries.length > 0, "the outline refuses the badge label");
    summaries.forEach((summary) => {
      assert.deepEqual(summary, {
        slotId,
        field: `input.${slotId}`,
        reason: "word-overflow",
      });
    });
  });
});

test("a route summary card outline with colour alpha 0 admits wrapped text that needs the outline's room", () => {
  const { report } = prepareStockFitWitness(
    _createRouteCardWitness(TRANSPARENT),
  );
  assert.equal(report.ok, true, JSON.stringify(report.issues));
});

test("an opaque route summary card outline refuses the same text as height-overflow at header.route", () => {
  const { report } = prepareStockFitWitness(_createRouteCardWitness(OPAQUE));
  assert.deepEqual(getIssueSummaries(report), [
    { slotId: "header.route", field: "input.route", reason: "height-overflow" },
  ]);
});
