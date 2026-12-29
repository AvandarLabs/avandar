import assert from "node:assert/strict";
import test from "node:test";
import classicDocument from "../../../themes/classic.theme.json";
import { stockContracts } from "../registry/stockContracts";
import {
  assertBatch01Rejected as _assertRejected,
  exerciseBatch01Paint as _exercise,
} from "./batch01Paint.fixtures";
import type { VideoThemePatch } from "../../videoTheme/videoTheme.types";
import { propEq } from "@avandar/utils";

const ROUND_PANEL = {
  components: { Panel: { defaultProps: { radius: 140 } } },
};

test("Data Pipeline rejects enlarged stage text across its rounded panel", () => {
  const fontSizes = Object.fromEntries(
    Object.entries(classicDocument.fontSizes).map(([key, size]) => {
      return [key, `${Math.round(Number.parseFloat(size) * 1.5)}px`];
    }),
  );
  _assertRejected(
    _exercise(
      { preset: "data-pipeline" },
      [
        ROUND_PANEL,
        { fontSizes },
        {
          other: {
            video: {
              semantic: { text: { graphic: { pill: { family: "courier" } } } },
            },
          },
        },
      ],
      179,
    ),
    "stages.1.label",
  );
});

test("Schema Mapping rejects titles that cross the actual curved panel edge", () => {
  const input = {
    ...stockContracts["schema-mapping"].defaultInput,
    sourceLabel: "Wide words Wide word",
    targetLabel: "Wide words Wide word",
  };
  const result = _exercise(
    { preset: "schema-mapping", input },
    [ROUND_PANEL],
    179,
  );
  _assertRejected(result, "sourceLabel");
  assert.ok(
    result.report.issues.some(propEq("field", "input.targetLabel")),
  );
});

(
  [
    { preset: "dot-matrix", copy: "fictionalData", letterSpacing: 0.06 },
    { preset: "status-cycle", copy: "exampleState", letterSpacing: 0.08 },
  ] as const
).forEach(({ preset, copy, letterSpacing }) => {
  test(`${preset} rejects badge ink outside its rounded pill`, () => {
    _assertRejected(
      _exercise(
        { preset },
        [
          {
            components: { Pill: { defaultProps: { radius: 11, height: 22 } } },
            other: {
              video: {
                semantic: {
                  corner: { scale: 3 },
                  text: {
                    graphic: {
                      pill: {
                        family: "inter",
                        size: 16,
                        lineHeight: 1.3,
                        letterSpacing,
                      },
                    },
                  },
                },
              },
            },
          },
        ],
        90,
      ),
      `displayCopy.${copy}`,
    );
  });
});

test("Stagger Cards rejects detail below the canvas during its entrance", () => {
  _assertRejected(
    _exercise(
      { preset: "stagger-cards" },
      [
        {
          other: {
            video: {
              semantic: {
                motion: {
                  entranceStyle: "rise",
                  entrance: {
                    distance: 220,
                    duration: 30,
                    easing: [0, 0, 1, 1],
                  },
                  tempo: 1,
                  stagger: { list: 0 },
                },
              },
            },
          },
        },
      ],
      37,
    ),
    "cards.3.detail",
  );
});

test("a hidden Line Trace reference keeps its Classic budget and stays absent in a curated face", () => {
  const request = {
    preset: "line-trace",
    input: {
      ...stockContracts["line-trace"].defaultInput,
      referenceLabel: "W".repeat(16),
      showReference: false,
    },
  } as const;
  _assertRejected(_exercise(request, [], 90, "classic"), "referenceLabel");
  const curated = _exercise(request, [], 90);
  assert.equal(curated.report.ok, true);
  assert.doesNotMatch(curated.draw(), /data-text-slot="referenceLabel"/u);
});

test("Node Traversal keeps width-only Classic admission at the bottom edge", () => {
  const original = stockContracts["node-traversal"].defaultInput;
  const nodes = original.nodes.map((node, index) => {
    return index === 0 ? { ...node, y: 464 } : node;
  });
  const request = {
    preset: "node-traversal",
    input: { ...original, nodes },
  } as const;
  const patches = [
    { components: { Node: { defaultProps: { radiusLg: 200 } } } },
  ];
  const classic = _exercise(request, patches, 90, "classic");
  assert.equal(classic.report.ok, true, JSON.stringify(classic.report.issues));
  assert.doesNotThrow(classic.draw);
  _assertRejected(_exercise(request, patches, 90), "nodes.0.label");
});

function _graphicPatch(graphic: Record<string, unknown>): VideoThemePatch {
  return { other: { video: { semantic: { text: { graphic } } } } };
}

test("Scan Lines reports unsupported text and scoped size on the authored field", () => {
  const base = stockContracts["scan-lines"].defaultInput;
  const unsupported = _exercise(
    { preset: "scan-lines", input: { ...base, fields: ["אב"] } },
    [],
    90,
    "figtree-studio",
  );
  _assertRejected(unsupported, "fields.0");
  assert.ok(
    unsupported.report.issues.some(({ field, reason }) => {
      return field === "input.fields.0" && reason === "unsupported-sequence";
    }),
  );

  const oversized = _exercise(
    { preset: "scan-lines" },
    [{ fontSizes: { xl: "200px" } }],
    90,
  );
  _assertRejected(oversized, "fields.0");
});

test("Source Merge checks a thick visible chip outline at the badge", () => {
  const input = stockContracts["source-merge"].defaultInput;
  const sources = [{ ...input.sources[0]!, kind: "WWW" }];
  _assertRejected(
    _exercise(
      {
        preset: "source-merge",
        input: { ...input, sources },
      },
      [
        {
          components: {
            SourceMerge: {
              defaultProps: { chipStrokeWidth: 16, chipStrokeAlpha: 1 },
            },
          },
        },
        _graphicPatch({
          pill: { family: "figtreeStudio", size: 13, lineHeight: 1.5 },
        }),
      ],
      170,
      "figtree-studio",
    ),
    "sources.0.kind",
  );
});

test("Source Merge checks the destination label against a thick visible panel outline", () => {
  const input = stockContracts["source-merge"].defaultInput;
  _assertRejected(
    _exercise(
      {
        preset: "source-merge",
        input: {
          ...input,
          sources: [{ ...input.sources[0]!, name: "A" }],
          destination: { ...input.destination, label: "WWWWWWW" },
        },
      },
      [
        { components: { Panel: { defaultProps: { strokeWidth: 72 } } } },
        _graphicPatch({ itemLabel: { family: "arial" } }),
      ],
      170,
      "figtree-studio",
    ),
    "destination.label",
  );
});

test("Line Trace reports the affected static tick with its authored identity", () => {
  const { report } = _exercise(
    { preset: "line-trace" },
    [_graphicPatch({ pill: { size: 120, letterSpacing: 0.2 } })],
    90,
  );
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some(({ slotId, fieldPath }) => {
      return (
        slotId === "ticks.100" && fieldPath.join(".") === "input.ticks.100"
      );
    }),
  );
});

test("Dot Matrix applies the frozen label budget while its legend is hidden", () => {
  const input = stockContracts["dot-matrix"].defaultInput;
  const groups = input.groups.map((group, index) => {
    return index === 0 ? { ...group, label: "WWWWWWWW" } : group;
  });
  const request = {
    preset: "dot-matrix",
    input: { ...input, groups, showLegend: false },
  } as const;
  _assertRejected(_exercise(request, [], 90, "classic"), "groups.0.label");
  _assertRejected(
    _exercise(request, [_graphicPatch({ caption: { family: "arial" } })], 90),
    "groups.0.label",
  );
  const curated = _exercise(request, [], 90);
  assert.equal(curated.report.ok, true);
  assert.doesNotMatch(curated.draw(), /WWWWWWWW/);
});

test("equal card headings retain distinct authored field identities in the SVG", () => {
  const input = stockContracts["stagger-cards"].defaultInput;
  const request = {
    preset: "stagger-cards",
    input: {
      ...input,
      cards: input.cards.map((card) => {
        return { ...card, label: "Repeat" };
      }),
    },
  } as const;
  const result = _exercise(request, [], 179);
  assert.equal(result.report.ok, true, JSON.stringify(result.report.issues));
  const markup = result.draw();
  assert.equal(
    [...markup.matchAll(/aria-label="Repeat"/g)].length,
    input.cards.length,
  );
  assert.deepEqual(
    [...markup.matchAll(/data-text-slot="cards\.(\d+)\.label"/g)].map(
      (match) => {
        return Number(match[1]);
      },
    ),
    input.cards.map((_, index) => {
      return index;
    }),
  );
});
