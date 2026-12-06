import assert from "node:assert/strict";
import test from "node:test";
import { getStockRequestTextFitReport } from "../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { stockContracts } from "../registry/stockContracts";
import { drawStock } from "../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { getRenderedTextFitReport } from "../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import type { VideoThemePatch } from "../../videoTheme/videoTheme.types";
import type { StockRequest } from "../contracts/StockContract.types";

type Witness = {
  request: StockRequest;
  themeId: "classic" | "figtree-studio";
  patch: VideoThemePatch;
};

function _checkWitness({ request, themeId, patch }: Readonly<Witness>) {
  const theme = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
    patches: [patch],
  });
  const overrideIds = [request.preset];
  const report = getStockRequestTextFitReport({ request, theme, overrideIds });
  const source = VideoThemeSnapshots.toSource({ snapshot: theme, overrideIds });
  try {
    return {
      report,
      source,
      markup: drawStock(request, source, 150),
      drawError: "",
    };
  } catch (error) {
    assert.ok(error instanceof Error);
    return { report, source, markup: "", drawError: error.message };
  }
}

test("Actor Attribution Split refuses a label cut off by the rounded ledger", () => {
  const preset = "actor-attribution-split";
  const input = structuredClone(stockContracts[preset].defaultInput);
  input.events[0].label = "H";
  const { report, drawError } = _checkWitness({
    request: { preset, input },
    themeId: "figtree-studio",
    patch: { other: { video: { semantic: { corner: { card: "100px" } } } } },
  });
  const issue = report.issues.find(({ fieldPath }) => {
    return fieldPath.join(".") === "input.events.0.label";
  });
  assert.deepEqual(
    {
      ok: report.ok,
      slot: issue?.slotId.split("::").at(-1),
      reason: issue?.reason,
      refusesDraw: /events\.0\.label: word-overflow/u.test(drawError),
    },
    {
      ok: false,
      slot: "events.0.label",
      reason: "word-overflow",
      refusesDraw: true,
    },
  );
});

test("Bounded Location Displacement refuses ink on the local map stroke", () => {
  const preset = "bounded-location-displacement";
  const input = structuredClone(stockContracts[preset].defaultInput);
  input.showLocalOriginal = false;
  input.locations = [
    {
      ...input.locations[0],
      label: "Point",
      x: 40,
      y: 10,
      offsetX: 0,
      offsetY: -10,
    },
  ];
  input.radiusUnits = 10;
  const { report, drawError } = _checkWitness({
    request: { preset, input },
    themeId: "figtree-studio",
    patch: {
      other: {
        video: {
          semantic: { text: { graphic: { data: { size: "13.6px" } } } },
        },
      },
    },
  });
  const issue = report.issues.find(({ slotId }) => {
    return slotId.endsWith("locations.0.localIndex");
  });
  assert.deepEqual(
    {
      ok: report.ok,
      fieldPath: issue?.fieldPath,
      reason: issue?.reason,
      refusesDraw:
        /locations\.0\.localIndex: height-overflow.*field locations\.0/u.test(
          drawError,
        ),
    },
    {
      ok: false,
      fieldPath: ["input", "locations", 0],
      reason: "height-overflow",
      refusesDraw: true,
    },
  );
});

function _lunchWitness(
  themeId: Witness["themeId"],
  data: { lineHeight: number; family?: string },
) {
  const preset = "school-lunch-tray-composition";
  const input = structuredClone(stockContracts[preset].defaultInput);
  input.plannedComponents[0].label = "W".repeat(20);
  input.showComponentNames = true;
  const request = { preset, input } satisfies StockRequest;
  const outcome = _checkWitness({
    request,
    themeId,
    patch: { other: { video: { semantic: { text: { graphic: { data } } } } } },
  });
  return { request, ...outcome };
}

test("School Lunch Tray Composition preserves Classic wrapping for tall lines", () => {
  (["classic", "figtree-studio"] as const).forEach((themeId) => {
    const { report, drawError, markup } = _lunchWitness(themeId, {
      lineHeight: 3,
      family: "arial",
    });
    assert.deepEqual({ ok: report.ok, drawError }, { ok: true, drawError: "" });
    assert.match(
      markup,
      /<tspan x="-34" dy="0">W{8}<\/tspan><tspan x="-34" dy="36">W{8}<\/tspan><tspan x="-34" dy="36">W{4}<\/tspan>/u,
    );
    const layout = Object.values(report.layouts).find(({ slot }) => {
      return slot.slotId.endsWith("trays.0.components.0.label");
    });
    assert.equal(layout?.profile, "classic");
  });
});

test("School Lunch Tray Composition enforces the compartment enclosure for a curated data role", () => {
  const { request, report, source, drawError } = _lunchWitness("classic", {
    lineHeight: 3,
    family: "figtreeStudio",
  });
  assert.equal(report.ok, false);
  const issue = report.issues.find(({ slotId }) => {
    return slotId.endsWith("trays.0.components.0.label");
  });
  assert.deepEqual(issue?.fieldPath, [
    "input",
    "plannedComponents",
    0,
    "label",
  ]);
  const painted = getRenderedTextFitReport({
    request,
    outerSource: source,
    frames: [150],
  });
  assert.ok(
    painted.issues.some(({ slotId, field }) => {
      return (
        slotId === "trays.0.components.0.label" && field === "availableBounds"
      );
    }),
    JSON.stringify(painted.issues),
  );
  assert.match(
    drawError,
    /trays\.0\.components\.0\.label: (?:word|height)-overflow.*field plannedComponents\.0\.label/u,
  );
});
