/** Travel Time Network Frontier checked SVG paint and timeline parity. */

import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { DestinationMarker } from "../presets/TravelTimeNetworkFrontier/DestinationMarker";
import { getTravelCostsFromInput } from "../presets/TravelTimeNetworkFrontier/getTravelCostsFromInput";
import { CostLabel } from "../presets/TravelTimeNetworkFrontier/NetworkDestinations/CostLabel";
import { DestinationLedgerRow } from "../presets/TravelTimeNetworkFrontier/NetworkDestinations/DestinationLedgerRow";
import { RoadCostRow } from "../presets/TravelTimeNetworkFrontier/RoadCostRow";
import { TravelFrontierCheckedLabel } from "../presets/TravelTimeNetworkFrontier/TravelFrontierCheckedLabel";
import { getTravelFrontierTimelineFromTheme } from "../presets/TravelTimeNetworkFrontier/TravelTimeNetworkFrontierTextGeometry";
import { StockTextSlotsContext } from "../primitives/StockTextSlotsContext";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { SurveillanceTravelVaccinationReunionFixtures as fixtures } from "./SurveillanceTravelVaccinationReunionFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/TravelTimeNetworkFrontier/TravelTimeNetworkFrontier.schema";

const preset = "travel-time-network-frontier";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _assertLiveFrameParity(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const resolved = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const pose = getTravelFrontierTimelineFromTheme(input, resolved)[frame];
  const liveTime =
    input.budgetMinutes *
    motion.ramp(frame, 46, motion.scale(64), motion.travel.easing);
  assert.ok(Math.abs(liveTime - pose.time) < 1e-3);
  input.roads.forEach((_road, index) => {
    const liveOpacity = motion.ramp(
      frame,
      13 + index * motion.stagger.list,
      motion.hero,
      motion.reveal.easing,
    );
    assert.ok(Math.abs(liveOpacity - pose.roadOpacity[index]) < 1e-3);
  });
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

function _assertDirectSlotFailure(
  input: Readonly<Input>,
  source: VideoThemeSource,
  targetSlotId: string,
  earlierPassingSlotIds: readonly string[],
): void {
  const issueIds = new Set(
    fixtures.report(preset, input, source).issues.map((issue) => {
      return issue.slotId;
    }),
  );
  earlierPassingSlotIds.forEach((slotId) => {
    assert.equal(issueIds.has(slotId), false, slotId);
  });
  assert.equal(issueIds.has(targetSlotId), true, targetSlotId);
  assert.throws(
    () => {
      return fixtures.renderDirect(preset, input, source, 150);
    },
    new RegExp(targetSlotId.replaceAll(".", "\\.")),
  );
}

function _mountSlotMarkup(
  source: VideoThemeSource,
  slots: readonly TextSlot[],
  element: ReturnType<typeof createElement>,
): string {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(
        StockTextSlotsContext.Provider,
        { value: slots },
        createElement("svg", null, element),
      ),
    }),
  );
}

function _createMismatchElements(
  base: Readonly<Input>,
): ReadonlyArray<ReturnType<typeof createElement>> {
  const firstNode = getTravelCostsFromInput(base)[0];
  const nodeProps = {
    node: firstNode,
    index: 0,
    input: base,
    frame: 150,
    accent: "#9fefca",
  };
  return [
    createElement(TravelFrontierCheckedLabel, {
      slotId: "nodes.0.label",
      text: "Wrong label",
    }),
    createElement(DestinationMarker, nodeProps),
    createElement(DestinationLedgerRow, {
      ...nodeProps,
      highlightColor: "#ccc",
    }),
    createElement(CostLabel, { node: firstNode, index: 0 }),
    createElement(RoadCostRow, { road: base.roads[0], index: 0, opacity: 1 }),
  ];
}

test("travel frontier painted SVG spans match preflight with costs shown and hidden", () => {
  const source = fixtures.theme("figtreeStudio");
  const defaultInput = stockContracts[preset].defaultInput;
  const hiddenCostsInput = stockContracts[preset].fixtures[3].input;
  [defaultInput, hiddenCostsInput].forEach((input) => {
    assert.equal(fixtures.report(preset, input, source).ok, true);
    [20, 68, 150].forEach((frame) => {
      _assertLiveFrameParity(input, source, frame);
    });
  });
  const hiddenMarkup = fixtures.render(preset, hiddenCostsInput, source, 150);
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="nodes\.\d+\.cost"/);
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="roads\.\d+\.id"/);
});

test("travel frontier admits and paints all twelve primary face and weight instances", () => {
  const input = stockContracts[preset].defaultInput;
  PRIMARY_FONTS.forEach((font) => {
    PRIMARY_WEIGHTS.forEach((weight) => {
      const source = fixtures.patchDataText({ font, weight });
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      _assertLiveFrameParity(input, source, 68);
      _assertLiveFrameParity(input, source, 150);
    });
  });
});

test("travel frontier throws directly in DestinationMarker, DestinationLedgerRow, and TravelFrontierCheckedLabel", () => {
  const base = stockContracts[preset].defaultInput;
  const classic = fixtures.classic();
  assert.equal(fixtures.report(preset, base, classic).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, base, classic, 150);
  });
  const roughShape = fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { shape: "$sketch.profile.rough" } } },
      },
    },
  });
  _assertDirectSlotFailure(base, roughShape, "nodes.0.marker", []);
  const hugeIndex = fixtures.patchTheme({
    patch: { fontSizes: { xs: "96px" } },
  });
  _assertDirectSlotFailure(base, hugeIndex, "nodes.0.index", [
    "nodes.0.marker",
  ]);
  const missingNodeLabel: Input = {
    ...base,
    nodes: base.nodes.map((node, index) => {
      return index === 0 ? { ...node, label: "Stop 界" } : node;
    }),
  };
  _assertDirectSlotFailure(
    missingNodeLabel,
    fixtures.theme(),
    "nodes.0.label",
    ["nodes.0.marker", "nodes.0.index"],
  );
});

test("travel frontier throws directly in CostLabel and RoadCostRow with earlier mounted slots passing", () => {
  const base = stockContracts[preset].defaultInput;
  const largeCost = fixtures.patchTheme({
    patch: { fontSizes: { md: "96px" } },
  });
  _assertDirectSlotFailure(base, largeCost, "nodes.0.cost", [
    "nodes.0.marker",
    "nodes.0.index",
    "nodes.0.label",
  ]);
  const missingRoadId: Input = {
    ...base,
    roads: base.roads.map((road, index) => {
      return index === 0 ? { ...road, id: "r界" } : road;
    }),
  };
  _assertDirectSlotFailure(missingRoadId, fixtures.theme(), "roads.0.id", [
    "nodes.0.cost",
  ]);
  const bottomRoadInput: Input = {
    ...base,
    nodes: base.nodes.map((node, index) => {
      return index === 1 ? { ...node, x: 55, y: 95 } : { ...node, y: 95 };
    }),
  };
  const travelOver = fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [0.3, 2, 0.6, 2] } },
          semantic: {
            motion: {
              easingProfile: "authored",
              travel: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
  _assertDirectSlotFailure(bottomRoadInput, travelOver, "roads.0.minutes", [
    "roads.0.id",
  ]);
});

test("travel frontier throws invalid-input slotContext on mismatch in every checked paint component", () => {
  const base = stockContracts[preset].defaultInput;
  const source = fixtures.theme("figtreeStudio");
  const slots = fixtures.slots(preset, base, source);
  const tamperedIds = new Set([
    "nodes.0.marker",
    "nodes.0.index",
    "nodes.0.cost",
    "roads.0.minutes",
  ]);
  const tamperedSlots = slots.map((slot) => {
    return tamperedIds.has(slot.slotId) ? { ...slot, text: "MISMATCH" } : slot;
  });
  _createMismatchElements(base).forEach((element, index) => {
    assert.throws(() => {
      return _mountSlotMarkup(
        source,
        index === 0 ? slots : tamperedSlots,
        element,
      );
    }, /invalid-input slotContext/);
  });
});

test("travel frontier rejects missing glyphs on curated faces while keeping Classic admission", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].defaultInput,
    modeLabel: "Walking network 界",
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "modeLabel" &&
          issue.reason === "unsupported-sequence"
        );
      }),
    );
    assert.throws(() => {
      return fixtures.render(preset, missingGlyphInput, source, 150);
    });
  });
  const classic = fixtures.classic();
  assert.equal(fixtures.report(preset, missingGlyphInput, classic).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, missingGlyphInput, classic, 150);
  });
});
