import assert from "node:assert/strict";
import test from "node:test";
import { getStockRequestTextFitReport } from "../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { stockContracts } from "../registry/stockContracts";
import {
  createGraphicTextPatch,
  drawStock,
} from "../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { getRenderedTextFitReport } from "../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { exerciseBatch01Paint } from "./batch01Paint.fixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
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

function _lunchWitness({
  themeId,
  data,
}: Readonly<{
  themeId: Witness["themeId"];
  data: { lineHeight: number; family?: string };
}>) {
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
    const { report, drawError, markup } = _lunchWitness({
      themeId,
      data: {
        lineHeight: 3,
        family: "arial",
      },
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
  const { request, report, source, drawError } = _lunchWitness({
    themeId: "classic",
    data: {
      lineHeight: 3,
      family: "figtreeStudio",
    },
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

test("reordered Actor Attribution account labels keep all seven authored source paths", () => {
  const preset = "actor-attribution-split";
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    accounts: [base.accounts[2]!, base.accounts[0]!, base.accounts[1]!],
    collaborators: [base.collaborators[1]!, base.collaborators[0]!],
  };
  const result = exerciseBatch01Paint(
    { preset, input },
    [],
    119,
    "figtree-studio",
  );
  assert.equal(result.report.ok, true, JSON.stringify(result.report.issues));
  const markup = result.draw();
  const sourceIndexes = {
    "collaborators.0.account": 0,
    "collaborators.1.account": 2,
    "accounts.shared.label": 1,
    "events.0.account": 1,
    "events.1.account": 1,
    "events.2.account": 2,
    "events.3.account": 0,
  };
  Object.entries(sourceIndexes).forEach(([slotId, sourceIndex]) => {
    const measured = result.report.layouts[`stock:${preset}::${slotId}`];
    assert.ok(measured?.profile === "generic", slotId);
    assert.deepEqual(measured.slot.fieldPath, [
      "accounts",
      sourceIndex,
      "label",
    ]);
    const copy = input.accounts[sourceIndex]!.label;
    assert.equal(measured.slot.text, copy);
    const text = [
      ...markup.matchAll(/<text [^>]*data-text-slot="([^"]+)"[^>]*>/gu),
    ].find((match) => {
      return match[1] === slotId;
    });
    assert.ok(text?.[0].includes(`aria-label="${copy}"`), slotId);
  });
});

["figtreeStudio", "inter", "jetbrainsMono"].forEach((family) => {
  [400, 500, 600, 700].forEach((weight) => {
    test(`Actor Attribution paints 19 identities with ${family} at ${weight}`, () => {
      const preset = "actor-attribution-split";
      const base = stockContracts[preset].defaultInput;
      const result = exerciseBatch01Paint(
        {
          preset,
          input: { ...base, copy: { ...base.copy, choice: "Choose accounts" } },
        },
        [
          createGraphicTextPatch({
            data: { family, weight: String(weight), lineHeight: 1.5 },
          }),
        ],
        150,
        "figtree-studio",
      );
      assert.equal(
        result.report.ok,
        true,
        JSON.stringify(result.report.issues),
      );
      const markup = result.draw();
      assert.equal([...markup.matchAll(/data-text-slot=/gu)].length, 19);
      const measured =
        result.report.layouts["stock:actor-attribution-split::copy.choice"];
      assert.ok(measured?.profile === "generic");
      assert.equal(measured.slot.role.fontId, family);
      assert.equal(measured.slot.role.fontWeight, weight);
      assertGeospatialSlotPaint(measured, markup);
    });
  });
});

test("Bounded Location public index fits its actual radius-eight badge until the data type grows", () => {
  const preset = "bounded-location-displacement";
  const admitted = exerciseBatch01Paint(
    { preset },
    [
      createGraphicTextPatch({
        data: { size: 14, lineHeight: 1.5 },
      }),
    ],
    150,
    "figtree-studio",
  );
  const index =
    admitted.report.layouts[
      "stock:bounded-location-displacement::locations.0.publicIndex"
    ];
  assert.ok(
    index?.profile === "generic",
    JSON.stringify(admitted.report.issues),
  );
  assert.equal(admitted.report.ok, true);
  const center = { x: 500 + 36 * 3.8, y: 180 + 44 * 2.2 };
  assert.equal(index.slot.x, center.x);
  assert.equal(index.slot.y, center.y + 4);
  const markup = admitted.draw();
  assert.match(markup, /data-public-coordinate="36,44"[^>]*r="8"/u);
  assertGeospatialSlotPaint(index, markup);

  const rejected = exerciseBatch01Paint(
    { preset },
    [
      createGraphicTextPatch({
        data: { size: 20, lineHeight: 1.5 },
      }),
    ],
    150,
    "figtree-studio",
  );
  assert.equal(rejected.report.ok, false);
  assert.partialDeepStrictEqual(rejected.report.issues, [
    {
      slotId: "locations.0.publicIndex",
      field: "input.locations.0",
      reason: "word-overflow",
    },
    {
      slotId: "locations.0.publicIndex",
      field: "input.locations.0",
      reason: "height-overflow",
    },
  ]);
  assert.ok(
    rejected.report.issues.every(({ reason }) => {
      return reason !== "invalid-input";
    }),
  );
  assert.throws(rejected.draw, /locations\.0\.publicIndex: word-overflow/u);
});
