import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { stockContracts } from "../registry/stockContracts";
import { createGraphicTextPatch } from "../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { exerciseBatch01Paint } from "./batch01Paint.fixtures";
import { getChartSource } from "./chartSlots.fixtures";
import type { StockRequest } from "../contracts/StockContract.types";

test("geospatial neighboring text reserves every anchored finite count state", async () => {
  const { getGeospatialRawSlot, withGeospatialTextClearance } =
    await import("../presets/geospatial/geospatialTextSlots");
  const { getStockTextLayoutFromSlot } =
    await import("../contracts/stockTextLayout/getStockTextLayoutFromSlot");
  const theme = makeResolvedVideoThemeFromSource(getChartSource());
  const count = getGeospatialRawSlot(theme, {
    item: "geospatial",
    slotId: "count",
    fieldPath: ["rows"],
    text: "1",
    envelopeTexts: ["888"],
    x: 0,
    y: 20,
    width: 100,
  });
  const label = getGeospatialRawSlot(theme, {
    item: "geospatial",
    slotId: "label",
    fieldPath: ["labels", "total"],
    text: "Label",
    x: 20,
    y: 20,
    width: 100,
  });
  const slots = withGeospatialTextClearance(
    [count, label],
    [{ slotId: "label", left: ["count"] }],
  );
  assert.equal(getStockTextLayoutFromSlot(slots[1]).ok, false);
});

test("Triage reports the changed fixture's unsupported ID in JetBrains Mono at frame 65", () => {
  const preset = "coordinate-quality-triage";
  const changed = stockContracts[preset].fixtures.find(({ id }) => {
    return id === "changed";
  });
  assert.ok(changed);
  const result = exerciseBatch01Paint(
    { preset, input: changed.input },
    [
      createGraphicTextPatch({
        data: { family: "jetbrainsMono", lineHeight: 1.5 },
      }),
    ],
    65,
    "figtree-studio",
  );
  assert.equal(result.report.ok, false);
  assert.partialDeepStrictEqual(result.report.issues, [
    {
      slotId: "rows.1.id",
      field: "input.rows.1.id",
      reason: "unsupported-sequence",
      fontId: "jetbrainsMono",
    },
  ]);
  assert.throws(result.draw, /rows\.1\.id: unsupported-sequence/u);
});

test("Triage rejects duplicate authored IDs in both typography profiles", () => {
  const preset = "coordinate-quality-triage";
  const base = stockContracts[preset].defaultInput;
  const request = {
    preset,
    input: { ...base, rows: [base.rows[0]!, base.rows[0]!] },
  } satisfies StockRequest;
  (["classic", "figtree-studio"] as const).forEach((theme) => {
    const result = exerciseBatch01Paint(request, [], 65, theme);
    assert.equal(result.report.ok, false);
    assert.partialDeepStrictEqual(result.report.issues, [
      {
        field: "input.rows",
        reason: "invalid-input",
      },
    ]);
    assert.throws(result.draw, /unique/iu);
  });
});

test("Triage paints the moving row index at its own circle throughout travel", () => {
  const preset = "coordinate-quality-triage";
  const request = { preset } as const;
  const early = exerciseBatch01Paint(request, [], 65, "figtree-studio");
  assert.equal(early.report.ok, true, JSON.stringify(early.report.issues));
  const earlyMarkup = early.draw();
  const settledMarkup = exerciseBatch01Paint(
    request,
    [],
    150,
    "figtree-studio",
  ).draw();
  const position = /<circle cx="([^"]+)" cy="([^"]+)"[^>]*data-row-token="b"/u;
  const earlyPosition = earlyMarkup.match(position);
  const settledPosition = settledMarkup.match(position);
  assert.ok(earlyPosition && settledPosition);
  assert.notDeepEqual(earlyPosition.slice(1), settledPosition.slice(1));
  [earlyMarkup, settledMarkup].forEach((markup) => {
    const circle = markup.match(position);
    const span = markup.match(
      /data-text-slot="rows\.1\.token"[^>]*><tspan x="[^"]+" y="([^"]+)"/u,
    );
    assert.ok(circle && span);
    assert.equal(Number(span[1]), Number(circle[2]) + 4);
  });
});

test("Triage refuses the authored row key inside a thick circle outline", () => {
  const result = exerciseBatch01Paint(
    { preset: "coordinate-quality-triage" },
    [{ other: { video: { semantic: { stroke: { hairline: "10px" } } } } }],
    65,
    "figtree-studio",
  );
  assert.equal(result.report.ok, false);
  assert.partialDeepStrictEqual(result.report.issues, [
    { slotId: "rows.0.key", field: "input.rows.0.id", reason: "word-overflow" },
  ]);
  assert.throws(result.draw, /rows\.0\.key: word-overflow/u);
});
