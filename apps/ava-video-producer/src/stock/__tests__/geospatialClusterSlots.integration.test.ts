import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { MapClusterUnfold } from "../presets/MapClusterUnfold/MapClusterUnfold";
import { mapClusterUnfoldContract as contract } from "../presets/MapClusterUnfold/MapClusterUnfold.contract";
import {
  DEFAULT_INPUT,
  invalidInputs,
} from "../presets/MapClusterUnfold/MapClusterUnfold.fixtures";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { getGeospatialHugeSource } from "./geospatialSlotFixtures";
import type { Input } from "../presets/MapClusterUnfold/MapClusterUnfold.schema";

function _slots(input: unknown = DEFAULT_INPUT, source = getChartSource()) {
  const capability = stockContracts["map-cluster-unfold"].textLayout;
  assert.ok(
    capability,
    "cluster declares complete pure text without a renderer",
  );
  return capability.getSlots({
    input,
    theme: makeResolvedVideoThemeFromSource(source),
    canvas: { width: 960, height: 600 },
  });
}
function _report(input: unknown = DEFAULT_INPUT, source = getChartSource()) {
  return getTextFitReportFromContent({
    item: contract.id,
    revision: 0,
    slots: _slots(input, source),
  });
}
function _render(
  input: Input = DEFAULT_INPUT,
  source = getChartSource(),
  frame = 150,
) {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(MapClusterUnfold, {
        input,
        frame,
        accent: "#3caeff",
        id: "cluster",
      }),
    }),
  );
}
test("cluster pure producer retains constant, conditional, repeated and literal slots", () => {
  const ids = _slots().map((slot) => {
    return slot.slotId;
  });
  assert.deepEqual(ids, [
    "copy.context",
    "copy.before",
    "copy.after",
    "labels.points",
    "labels.clusters",
    ...[0, 1, 2, 3].flatMap((index) => {
      return [`points.${index}.label`, `points.${index}.id`];
    }),
    "clusters.0.label",
    "clusters.0.count",
    "clusters.1.label",
    "clusters.1.count",
    "labels.total",
    "locations.source.0",
    "locations.source.1",
    "locations.source.2",
    "locations.source.3",
    "locations.cluster.0",
    "locations.cluster.2",
  ]);
  const report = _report();
  assert.equal(report.ok, true, JSON.stringify(report.issues));
});
test("cluster every fixture retains classic behavior and curated exact declared drawing", () => {
  for (const font of ["arial", "figtreeStudio", "inter", "jetbrainsMono"]) {
    for (const fixture of contract.fixtures) {
      const source = getChartSource(font);
      const report = _report(fixture.input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${fixture.id}:${JSON.stringify(report.issues)}`,
      );
      for (const frame of [0, 80, 150]) {
        const markup = _render(fixture.input, source, frame);
        if (font === "arial") {
          assert.doesNotMatch(markup, /data-text-slot=/);
        } else {
          const painted = [...markup.matchAll(/data-text-slot="([^"]+)"/g)].map(
            (match) => {
              return match[1];
            },
          );
          assert.equal(new Set(painted).size, painted.length);
          for (const id of painted) {
            assert.ok(report.layouts[id], id);
            assertGeospatialSlotPaint(report.layouts[id], markup);
          }
          assert.equal(painted.length, (markup.match(/<text\b/g) ?? []).length);
        }
      }
    }
  }
});
test("cluster structural and classic semantics reject the same malformed membership", () => {
  const capability = stockContracts["map-cluster-unfold"].textLayout;
  assert.ok(capability);
  for (const input of invalidInputs) {
    assert.throws(() => {
      return _slots(input);
    });
    const standalone = contract.inputSchema.safeParse(input);
    const structural = capability.structuralSchema.safeParse(input);
    assert.ok(!standalone.success && !structural.success);
    assert.deepEqual(standalone.error.issues, structural.error.issues);
  }
});

test("cluster potential stationary badges omit provably unreachable singleton anchors", () => {
  const input = {
    ...DEFAULT_INPUT,
    points: [
      { id: "a", label: "A", x: 20, y: 20, clusterId: "a" },
      { id: "b", label: "B", x: 50, y: 50, clusterId: "b" },
      { id: "c", label: "C", x: 80, y: 80, clusterId: "c" },
    ],
    clusters: [
      { id: "a", label: "A", x: 20, y: 20 },
      { id: "b", label: "B", x: 50, y: 50 },
      { id: "c", label: "C", x: 80, y: 80 },
    ],
  };
  assert.deepEqual(
    _slots(input).filter((slot) => {
      return slot.slotId.startsWith("locations.stationary.");
    }),
    [],
  );
});

test("cluster stationary certificates retain duplicates, genuine crossings and conservative correlation", async () => {
  const { getMapClusterLocationSlots } =
    await import("../presets/MapClusterUnfold/getMapClusterLocationSlots");
  const { LocationCounts } =
    await import("../presets/MapClusterUnfold/LocationCounts/LocationCounts");
  const { ClusterTextSlots } =
    await import("../presets/MapClusterUnfold/ClusterTextSlots");
  const input = {
    ...DEFAULT_INPUT,
    points: [
      { id: "fixed", label: "Fixed", x: 50, y: 50, clusterId: "fixed" },
      { id: "cross", label: "Cross", x: 20, y: 20, clusterId: "far" },
      { id: "away", label: "Away", x: 90, y: 90, clusterId: "far" },
    ],
    clusters: [
      { id: "fixed", label: "Fixed", x: 50, y: 50 },
      { id: "far", label: "Far", x: 80, y: 80 },
    ],
  };
  const theme = makeResolvedVideoThemeFromSource(getChartSource());
  const slots = getMapClusterLocationSlots(input, theme);
  const conditional = slots.find((slot) => {
    return slot.slotId === "locations.stationary.0";
  });
  assert.ok(conditional && conditional.policy === "single-line");
  assert.deepEqual(conditional.envelopeTexts, ["2"]);
  assert.deepEqual(conditional.fieldPath, ["points", 0]);
  const markup = renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source: getChartSource(),
      element: "none",
      children: createElement(ClusterTextSlots, {
        input,
        children: createElement(LocationCounts, {
          input,
          grouping: 0.5,
          accent: "#3caeff",
        }),
      }),
    }),
  );
  assert.match(markup, /data-text-slot="locations.stationary.0"/);
  assert.match(markup, /data-location-count="2"/);
  const skew = {
    ...input,
    points: input.points.map((point, index) => {
      return index === 0 ? { ...point, y: 60 } : point;
    }),
    clusters: input.clusters.map((cluster, index) => {
      return index === 0 ? { ...cluster, y: 60 } : cluster;
    }),
  };
  assert.ok(
    getMapClusterLocationSlots(skew, theme).some((slot) => {
      return slot.slotId === "locations.stationary.0";
    }),
  );
  const dense = contract.fixtures.find((fixture) => {
    return fixture.id === "dense";
  })!.input;
  const duplicate = getMapClusterLocationSlots(dense, theme).find((slot) => {
    return slot.slotId === "locations.stationary.0";
  });
  assert.ok(duplicate && duplicate.policy === "single-line");
  assert.deepEqual(duplicate.envelopeTexts, ["8"]);
});
test("cluster literal IDs retain raw markers and casing while hidden unsupported IDs are absent", () => {
  const input = {
    ...DEFAULT_INPUT,
    points: DEFAULT_INPUT.points.map((point, index) => {
      return index === 0
        ? { ...point, id: "a \t\n\rß↦", label: "café" }
        : point;
    }),
  };
  const source = getScopedVideoThemeSource({
    outer: getChartSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: {
                  graphic: { data: { transform: "uppercase", lineHeight: 2 } },
                },
              },
            },
          },
        },
      ],
    },
  });
  const tight = _report(input);
  assert.ok(
    tight.issues.some((issue) => {
      return issue.slotId === "points.0.id" && issue.reason === "line-overlap";
    }),
  );
  const report = _report(input, source);
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const id = report.layouts["points.0.id"];
  assert.ok(id.profile === "generic");
  assert.equal(id.slot.text, "a \t\n\rß↦");
  assert.equal(id.layout.lines[0].text, "a·⇥↵␍ß↦");
  const markup = _render(input, source);
  assertGeospatialSlotPaint(id, markup);
  assert.match(markup, /<rect[^>]*data-literal-underline/);
  const unsupported = {
    ...DEFAULT_INPUT,
    points: DEFAULT_INPUT.points.map((point, index) => {
      return index === 0 ? { ...point, id: "界" } : point;
    }),
  };
  assert.ok(
    _report(unsupported).issues.some((issue) => {
      return issue.slotId === "points.0.id";
    }),
  );
  assert.equal(_report({ ...unsupported, showMemberIds: false }).ok, true);
  assert.ok(
    !_slots({ ...unsupported, showMemberIds: false }).some((slot) => {
      return slot.slotId === "points.0.id";
    }),
  );
});
test("cluster unbudgeted classic IDs and badges retain large role edits while generic enforces actual bounds", () => {
  const source = getGeospatialHugeSource;
  assert.equal(_report(DEFAULT_INPUT, source("arial")).ok, true);
  assert.doesNotThrow(() => {
    return _render(DEFAULT_INPUT, source("arial"));
  });
  const report = _report(DEFAULT_INPUT, source("figtreeStudio"));
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return issue.slotId === "locations.source.0";
    }),
  );
});

test("cluster badge family inheritance and literal data role retain distinct scoped provenance", () => {
  const source = getScopedVideoThemeSource({
    outer: getChartSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              atomic: { fontFamily: { scopedData: "inter" } },
              semantic: {
                text: {
                  graphic: {
                    data: {
                      family: "$atomic.fontFamily.scopedData",
                      weight: "$atomic.fontWeight.bold",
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
  const slots = _slots(DEFAULT_INPUT, source);
  const badge = slots.find((slot) => {
    return slot.slotId === "locations.source.0";
  })!;
  const id = slots.find((slot) => {
    return slot.slotId === "points.0.id";
  })!;
  assert.equal(badge.role.fontId, "figtreeStudio");
  assert.equal(id.role.fontId, "inter");
  assert.equal(badge.role.fontWeight, 700);
  assert.equal(badge.role.letterSpacing, undefined);
  const report = _report(DEFAULT_INPUT, source);
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const markup = _render(DEFAULT_INPUT, source);
  assertGeospatialSlotPaint(report.layouts["locations.source.0"], markup);
  assertGeospatialSlotPaint(report.layouts["points.0.id"], markup);
});
