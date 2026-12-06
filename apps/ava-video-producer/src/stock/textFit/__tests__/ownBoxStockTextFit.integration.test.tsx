import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { SentinelVideoTheme } from "../../../../tests/helpers/SentinelVideoTheme/SentinelVideoTheme";
import { getStockRequestTextFitReport } from "../../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { stockContracts } from "../../registry/stockContracts";
import {
  DEFAULT_TEXT_FIT_FRAMES,
  getRenderedTextFitReport,
} from "../getRenderedTextFitReport/getRenderedTextFitReport";
import { REJECTED_FIXTURES } from "./ownBoxStockTextFit.constants";
import {
  assertCanvasOverflow,
  assertPublishedIssue,
  createGraphicTextPatch,
  createLargeTypePatch,
  createOneBarRequest,
  drawStock,
  getClassicStressPatches,
  getClassicWidthChecks,
  getSourceWithThemePatch,
  isOwnBoxFixtureRejected,
} from "./ownBoxStockTextFitTestHelpers";
import type {
  StockPresetId,
  StockRequest,
} from "../../contracts/StockContract.types";

const THEME_IDS = ["classic", "figtree-studio", "inter-studio"] as const;
const library = BUILT_IN_VIDEO_THEMES;
Object.entries(REJECTED_FIXTURES).forEach(([preset, rejected]) => {
  const contract = stockContracts[preset as StockPresetId];
  THEME_IDS.forEach((themeId) => {
    test(`${preset} under ${themeId} measures own text boxes`, () => {
      assert.equal(contract.textLayout, undefined);
      assert.ok("renderTextFit" in contract && contract.renderTextFit === true);
      const theme = VideoThemeSnapshots.fromLibrary({ library, themeId });
      const scope = { snapshot: theme, overrideIds: [preset] };
      const source = VideoThemeSnapshots.toSource(scope);
      const defaultFixture = { id: "__default", input: contract.defaultInput };
      const inputs = [defaultFixture, ...contract.fixtures];
      inputs.forEach(({ id, input }) => {
        const request = { preset, input, schemaVersion: 1 } as StockRequest;
        const rendered = getRenderedTextFitReport({ request, theme });
        const published = getStockRequestTextFitReport({ request, theme });
        const expected = !isOwnBoxFixtureRejected(rejected, themeId, id);
        const diagnostic = `${id}: ${JSON.stringify(rendered.issues)}`;
        assert.equal(rendered.ok, expected, diagnostic);
        assert.equal(published.ok, expected, id);
        if (expected) {
          assert.notEqual(published.filmFontSignature, "");
          DEFAULT_TEXT_FIT_FRAMES.forEach((frame) => {
            assert.doesNotThrow(drawStock.bind(null, request, source, frame));
          });
        }
      });
    });
  });
});
test("a parcel ordinal that exceeds its own box fails preflight and drawing", () => {
  const preset = "aid-cargo-mode-handoff";
  const outerSource = getSourceWithThemePatch(
    "figtree-studio",
    createGraphicTextPatch({ value: { size: "103" } }),
  );
  const request = { preset, schemaVersion: 1 } as const;
  const frames = [40];
  const report = getRenderedTextFitReport({ request, outerSource, frames });
  assert.partialDeepStrictEqual(report.issues, [
    { slotId: "parcels.0.ordinal", reason: "word-overflow" },
  ]);
  assert.throws(
    drawStock.bind(null, request, outerSource, 40),
    /parcels\.0\.ordinal.*overflow/,
  );
});
test("Aid Cargo rejects canvas overflow in the first parcel label", () => {
  const preset = "aid-cargo-mode-handoff";
  const input = stockContracts[preset].defaultInput;
  const parcels = input.parcels.map((parcel, index) => {
    return index === 0 ? { ...parcel, label: "W".repeat(26) } : parcel;
  });
  assertCanvasOverflow(
    { preset, input: { ...input, parcels } },
    "parcels.0.label",
    createGraphicTextPatch({ data: { lineHeight: 4.2, letterSpacing: 0.18 } }),
  );
});
test("Community Coordination rejects canvas overflow in the scenario caption", () => {
  const preset = "community-coordination-table";
  const input = stockContracts[preset].defaultInput;
  assertCanvasOverflow(
    { preset, input: { ...input, scenarioCaption: "W".repeat(54) } },
    "scenarioCaption",
    createGraphicTextPatch({ data: { lineHeight: 3, letterSpacing: 0.6 } }),
  );
});
test("Decision Fork rejects canvas overflow in the selection label", () => {
  const preset = "decision-fork";
  const input = stockContracts[preset].defaultInput;
  assertCanvasOverflow(
    { preset, input: { ...input, scenarioLabel: "A", selectionLabel: "g" } },
    "selectionLabel",
    createGraphicTextPatch({ secondary: { size: "220px" } }),
  );
});
test("Classic Decision Fork admits and draws the dense outcome under the sentinel theme", () => {
  const preset = "decision-fork";
  const denseFixture = stockContracts[preset].fixtures.find(({ id }) => {
    return id === "dense";
  });
  assert.ok(denseFixture);
  const request = { preset, input: denseFixture.input } as const;
  const theme = VideoThemeSnapshots.fromLibrary({
    library,
    themeId: "classic",
    patches: [SentinelVideoTheme.SENTINEL_THEME],
  });
  const source = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds: [],
  });
  const report = getStockRequestTextFitReport({ request, theme });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  [90, 178].forEach((frame) => {
    const markup = drawStock(request, source, frame);
    const outcomeLabel =
      /<g aria-label="界{24}"><text\b[^>]*\by="449".*?<\/g>/gsu;
    const outcomeGroups = Array.from(
      markup.matchAll(outcomeLabel),
      ([group]) => {
        return group;
      },
    );
    assert.equal(outcomeGroups.length, 4, `frame ${frame}`);
    // The four outcome groups are identical at both frames in declared Classic.
    const outcomeMarkup = `${outcomeGroups.join("\n")}\n`;
    const hash = createHash("sha256").update(outcomeMarkup).digest("hex");
    assert.equal(
      hash,
      "96793afa0ddb4f9539d003289029d5488953fd0d35d47b31c7489c94650251ff",
      `frame ${frame}`,
    );
  });
});
test("Figtree Decision Fork rejects an outcome over its card's line budget", () => {
  const preset = "decision-fork";
  const request = {
    preset,
    input: {
      ...stockContracts[preset].defaultInput,
      prompt: "Q",
      branches: [
        { id: "a", condition: "x", outcome: "W".repeat(24) },
        { id: "b", condition: "x", outcome: "x" },
      ],
      selectedBranchId: "a",
    },
  } satisfies StockRequest;
  const theme = VideoThemeSnapshots.fromLibrary({
    library,
    themeId: "figtree-studio",
    patches: [createGraphicTextPatch({ choice: { size: "28px" } })],
  });
  const source = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds: [],
  });
  const report = getStockRequestTextFitReport({ request, theme });
  assert.equal(report.ok, false);
  const issue = report.issues.find(({ slotId }) => {
    return slotId === "branches.0.outcome";
  });
  assert.ok(issue, JSON.stringify(report.issues));
  assert.equal(issue.reason, "line-overflow");
  assert.deepEqual(issue.fieldPath, ["input", "branches", 0, "outcome"]);
  assert.throws(
    drawStock.bind(null, request, source, 178),
    /branches\.0\.outcome: line-overflow/u,
  );
});
test("Classic network details retain the original 170-unit width gate", () => {
  const preset = "network-graph";
  const input = stockContracts[preset].defaultInput;
  const themeId = "classic";
  const theme = VideoThemeSnapshots.fromLibrary({ library, themeId });
  const detailCases = [
    [12, true],
    [16, false],
  ] as const;
  detailCases.forEach(([length, shouldFit]) => {
    const nodes = input.nodes.map((node, index) => {
      return index === 0 ? { ...node, detail: "W".repeat(length) } : node;
    });
    const report = getStockRequestTextFitReport({
      request: { preset, input: { ...input, nodes } },
      theme,
    });
    assert.equal(report.ok, shouldFit, `${length} W characters`);
    if (!shouldFit) {
      assert.partialDeepStrictEqual(report.issues, [
        { slotId: "nodes.0.detail", reason: "word-overflow" },
      ]);
    }
  });
});
test("Classic chart and network width gates keep their authored Arial references under typography overrides", () => {
  const outerSource = getSourceWithThemePatch(
    "classic",
    createGraphicTextPatch({
      body: { size: "12px" },
      label: { size: "12px" },
      figure: { family: "$atomic.fontFamily.courier" },
    }),
  );
  getClassicWidthChecks().forEach(({ request, slotId }) => {
    const report = getRenderedTextFitReport({
      request,
      outerSource,
      frames: [0],
    });
    assert.partialDeepStrictEqual(
      report.issues,
      [{ slotId, reason: "word-overflow" }],
      `${request.preset}/${slotId}: ${JSON.stringify(report.issues)}`,
    );
  });
});
const STRESSED_CLASSIC_PRESETS = [
  "metric-counter",
  "network-graph",
  "bar-race",
  "code-focus",
] as const;
(["figtree-studio", "inter-studio"] as const).forEach((themeId) => {
  test(`Aid Cargo admits the translated parcel ordinal under ${themeId} large type`, () => {
    const request = { preset: "aid-cargo-mode-handoff" } as const;
    const frame = 150;
    const patch = createLargeTypePatch();
    const outerSource = getSourceWithThemePatch(themeId, patch);
    const frames = [frame];
    const report = getRenderedTextFitReport({ request, outerSource, frames });
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    assert.match(
      drawStock(request, outerSource, frame),
      /data-text-slot="parcels\.0\.ordinal"/u,
    );
  });
});
STRESSED_CLASSIC_PRESETS.forEach((preset) => {
  test(`Classic ${preset} admits its default under typography stress`, () => {
    const request = { preset };
    getClassicStressPatches().forEach(([stress, patch]) => {
      const outerSource = getSourceWithThemePatch("classic", patch);
      const report = getRenderedTextFitReport({ request, outerSource });
      const draw = drawStock.bind(null, request, outerSource, 150);
      const diagnostic = `${stress}: ${JSON.stringify(report.issues)}`;
      assert.doesNotThrow(draw, stress);
      assert.equal(report.ok, true, diagnostic);
    });
  });
});
test("Classic Bar Race preserves unbudgeted animated values and raw SVG", () => {
  const request = createOneBarRequest();
  const motion = {
    reveal: { easing: [0.3, 2, 0.6, 2] },
    travel: { easing: [0.3, 2, 0.6, 2] },
  };
  const text = { graphic: { code: { size: "200" } } };
  const outerSource = getSourceWithThemePatch("classic", {
    other: { video: { semantic: { motion, text } } },
  });
  const markup = drawStock(request, outerSource, 24);
  const animatedValue = /<text\b[^>]*font-size="200"[^>]*>\d+<\/text>/u;
  const value = markup.match(animatedValue)?.[0];
  assert.ok(value);
  assert.ok(Number(value.replace(/<[^>]+>/gu, "")) > 100);
  assert.doesNotMatch(value, /aria-label|data-text-slot/u);
  const report = getRenderedTextFitReport({ request, outerSource });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  assert.equal(report.layouts["bars.0.value"]?.slot.role.fontId, "courier");
});
test("curated Bar Race checks value positions between the default sample frames", () => {
  const request = createOneBarRequest();
  const motion = {
    easingProfile: "authored",
    tempo: 1,
    hero: 4,
    reveal: { easing: [1 / 3, 2, 2 / 3, 2] },
  };
  const outerSource = getSourceWithThemePatch("figtree-studio", {
    other: { video: { semantic: { motion } } },
  });
  assert.throws(
    drawStock.bind(null, request, outerSource, 14),
    /bars\.0\.value: word-overflow/u,
  );
  const report = getRenderedTextFitReport({ request, outerSource });
  assert.partialDeepStrictEqual(
    report.issues,
    [{ slotId: "bars.0.value", reason: "word-overflow" }],
    JSON.stringify(report.issues),
  );
});
test("capability legend overflow fails preflight and direct drawing", () => {
  const preset = "capability-matrix";
  const input = stockContracts[preset].fixtures.find(({ id }) => {
    return id === "minimum";
  })!.input;
  const request = {
    preset,
    input: {
      ...input,
      stateLabels: { ...input.stateLabels, unknown: "W".repeat(14) },
    },
  } as const;
  const graphicText = { data: { lineHeight: 4.2, letterSpacing: 0.18 } };
  const theme = VideoThemeSnapshots.fromLibrary({
    library,
    themeId: "figtree-studio",
    patches: [createGraphicTextPatch(graphicText)],
  });
  const source = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds: [],
  });
  const slotId = "stateLabels.unknown";
  assertPublishedIssue(request, theme, slotId, "height-overflow");
  assert.throws(
    drawStock.bind(null, request, source, 150),
    /stateLabels\.unknown.*height-overflow/u,
  );
});
