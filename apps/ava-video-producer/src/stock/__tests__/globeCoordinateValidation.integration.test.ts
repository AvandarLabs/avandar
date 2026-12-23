import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_INPUT } from "../presets/FictionalConflictGlobe/FictionalConflictGlobe.fixtures";
import { inputSchema } from "../presets/FictionalConflictGlobe/FictionalConflictGlobe.schema";
import { drawStock } from "../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { getRenderedTextFitReport } from "../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { prepareStockFitWitness } from "./stockFitDiagnostics.fixtures";
import type { StockFitWitness } from "./stockFitDiagnostics.fixtures";

const GLOBE_FRAME = 90;
const LATITUDE_TOO_BIG = "Too big: expected number to be <=70";
const THEMES = ["classic", "figtree-studio", "inter-studio"];

function _createFarLatitudeWitness(themeId: string): StockFitWitness {
  const input = structuredClone(DEFAULT_INPUT);
  input.incidents[0].latitude *= 1000;
  return {
    request: { preset: "fictional-conflict-globe", input },
    themeId,
    patches: [],
  };
}

function _getIssues(input: unknown): Array<{
  path: PropertyKey[];
  message: string;
}> {
  const result = inputSchema.safeParse(input);
  assert.ok(!result.success, "the input fails validation");
  return result.error.issues.map(({ path, message }) => {
    return { path, message };
  });
}

THEMES.forEach((themeId) => {
  test(`${themeId} reports latitude 24000 as one invalid-input issue at incidents.0.latitude`, () => {
    const { report } = prepareStockFitWitness(
      _createFarLatitudeWitness(themeId),
    );
    assert.deepEqual(
      report.issues.map(({ slotId, field, reason, message }) => {
        return { slotId, field, reason, message };
      }),
      [
        {
          slotId: "incidents.0.latitude",
          field: "input.incidents.0.latitude",
          reason: "invalid-input",
          message: LATITUDE_TOO_BIG,
        },
      ],
    );
  });
});

THEMES.forEach((themeId) => {
  test(`${themeId} frame ${GLOBE_FRAME} report refuses latitude 24000 at incidents.0.latitude`, () => {
    const witness = _createFarLatitudeWitness(themeId);
    const { source } = prepareStockFitWitness(witness);
    const atFrame = getRenderedTextFitReport({
      request: witness.request,
      outerSource: source,
      frames: [GLOBE_FRAME],
    });
    assert.deepEqual(
      atFrame.issues.map(({ slotId, reason }) => {
        return { slotId, reason };
      }),
      [{ slotId: "incidents.0.latitude", reason: "invalid-input" }],
    );
  });
});

THEMES.forEach((themeId) => {
  test(`${themeId} drawing latitude 24000 throws the ordinary schema error`, () => {
    const witness = _createFarLatitudeWitness(themeId);
    const { source } = prepareStockFitWitness(witness);
    assert.throws(
      () => {
        return drawStock(witness.request, source, GLOBE_FRAME);
      },
      {
        message: `fictional-conflict-globe: incidents.0.latitude: ${LATITUDE_TOO_BIG}`,
      },
    );
  });
});

(
  [
    [24000, LATITUDE_TOO_BIG],
    [95, LATITUDE_TOO_BIG],
    [-91, "Too small: expected number to be >=-60"],
  ] as const
).forEach(([latitude, message]) => {
  test(`latitude ${latitude} fails validation at incidents.0.latitude instead of throwing`, () => {
    assert.deepEqual(
      _getIssues({
        ...DEFAULT_INPUT,
        incidents: [
          { ...DEFAULT_INPUT.incidents[0], latitude },
          ...DEFAULT_INPUT.incidents.slice(1),
        ],
      }),
      [{ path: ["incidents", 0, "latitude"], message }],
    );
  });
});

test("a rear-only incident still fails validation with the endpoint visibility issue", () => {
  assert.deepEqual(
    _getIssues({
      ...DEFAULT_INPUT,
      incidents: [{ id: "rear", label: "Rear", latitude: 0, longitude: -95 }],
    }),
    [
      {
        path: ["incidents"],
        message: "At least one incident must face the endpoint view.",
      },
    ],
  );
});

// The endpoint visibility rule projects coordinates, so it runs only once the
// input has no other issue.
test("the endpoint visibility issue waits until every other issue is fixed", () => {
  assert.deepEqual(
    _getIssues({
      ...DEFAULT_INPUT,
      incidents: [{ id: "rear", label: "Rear", latitude: 71, longitude: -95 }],
    }),
    [{ path: ["incidents", 0, "latitude"], message: LATITUDE_TOO_BIG }],
  );
});

test("the incident identity issue still reports beside an out-of-range latitude", () => {
  const incident = { ...DEFAULT_INPUT.incidents[0], latitude: 95 };
  assert.deepEqual(
    _getIssues({ ...DEFAULT_INPUT, incidents: [incident, incident] }),
    [
      { path: ["incidents", 0, "latitude"], message: LATITUDE_TOO_BIG },
      { path: ["incidents", 1, "latitude"], message: LATITUDE_TOO_BIG },
      { path: ["incidents"], message: "Incident identities must be unique." },
    ],
  );
});
