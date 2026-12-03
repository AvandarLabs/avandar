import assert from "node:assert/strict";
import test from "node:test";
/** Cache Reuse painted spans, 12 faces, legacy role, and missing glyphs. */
import { propEq } from "@avandar/utils";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralFitTextFixtures } from "./GeneralFitTextFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { OutboxCacheDriftFixtures as fixtures } from "./OutboxCacheDriftFixtures";

const preset = "cache-reuse";

test("cache reuse checked paint matches Node preflight across miss, store, and hit poses", () => {
  const input = stockContracts[preset].defaultInput;
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    const source = getChartSource(font);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, `${font}:${JSON.stringify(report.issues)}`);

    const missMarkup = fixtures.render(preset, input, source, 40);
    [
      "request.label",
      "pathLabels.miss",
      "systemLabels.requester",
      "request.key.requester",
      "systemLabels.cache",
      "systemLabels.origin",
      "result.label.origin",
      "result.value.origin",
      "result.label.response",
      "result.value.response",
    ].forEach((slotId) => {
      assertGeospatialSlotPaint(report.layouts[slotId], missMarkup);
    });

    const storeMarkup = fixtures.render(preset, input, source, 85);
    [
      "pathLabels.store",
      "request.key.stored",
      "result.label.stored",
      "result.value.stored",
    ].forEach((slotId) => {
      assertGeospatialSlotPaint(report.layouts[slotId], storeMarkup);
    });

    const hitMarkup = fixtures.render(preset, input, source, 150);
    [
      "pathLabels.hit",
      "request.key.stored",
      "result.label.stored",
      "result.value.stored",
      "result.label.response",
      "result.value.response",
    ].forEach((slotId) => {
      assertGeospatialSlotPaint(report.layouts[slotId], hitMarkup);
    });
  });
});

test("cache reuse preserves measured spans and literal underlines across all twelve primary face instances", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    request: {
      ...stockContracts[preset].defaultInput.request,
      key: " tile\t7 ",
    },
    result: {
      ...stockContracts[preset].defaultInput.result,
      value: " val\n7 ",
    },
  };
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    (["400", "500", "600", "700"] as const).forEach((weight) => {
      const source = GeneralFitTextFixtures.source(font, weight, 0.04);
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      const storedKey = report.layouts["request.key.stored"];
      assert.ok(storedKey.profile === "generic");
      assert.equal(storedKey.style.font.fontId, font);
      assert.equal(storedKey.style.font.weight, Number(weight));
      const markup = fixtures.render(preset, input, source, 150);
      assertGeospatialSlotPaint(storedKey, markup);
      assertGeospatialSlotPaint(report.layouts["result.value.stored"], markup);
      assertGeospatialSlotPaint(report.layouts["result.value.origin"], markup);
      assertGeospatialSlotPaint(
        report.layouts["result.value.response"],
        markup,
      );
      assert.match(markup, /data-literal-underline=""/);
    });
  });
});

test("cache reuse retains large valid Classic data role while generic rejects overflowing literal panels", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    request: { key: "KEY-VALUE-LONG", label: "Q" },
    result: { label: "R", value: "STORED-RESULT-LONG" },
    systemLabels: { requester: "A", cache: "B", origin: "C" },
    pathLabels: { miss: "M", store: "S", hit: "H" },
  };
  const largeRole = (font: string) => {
    return getScopedVideoThemeSource({
      outer: getChartSource(font),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: {
                  text: {
                    graphic: {
                      data: { size: 48, weight: "700", letterSpacing: 0.4 },
                    },
                  },
                },
              },
            },
          },
        ],
      },
    });
  };
  assert.equal(fixtures.report(preset, input, largeRole("arial")).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, largeRole("arial"), 150);
  });
  const genericReport = fixtures.report(preset, input, largeRole("inter"));
  assert.equal(genericReport.ok, false);
  assert.ok(
    genericReport.issues.some(propEq("slotId", "request.key.requester")),
    JSON.stringify(genericReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, largeRole("inter"), 150);
  }, /request\.key\.requester/);
});

test("cache reuse rejects missing glyphs in both preflight and checked SSR drawing", () => {
  const base = stockContracts[preset].defaultInput;
  const unsupported = {
    ...base,
    request: {
      ...base.request,
      key: "界:7",
    },
  };
  const source = getChartSource("figtreeStudio");
  const report = fixtures.report(preset, unsupported, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "request.key.requester" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
  assert.throws(() => {
    return fixtures.render(preset, unsupported, source, 150);
  }, /request\.key\.requester/);
});
