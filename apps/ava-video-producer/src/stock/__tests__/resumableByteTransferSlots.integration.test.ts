import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getByteTransferFromFrame } from "../presets/ResumableByteTransfer/getByteTransferFromFrame";
import { ResumableByteTransfer } from "../presets/ResumableByteTransfer/ResumableByteTransfer";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralFitTextFixtures } from "./GeneralFitTextFixtures";
import { GeneralLiteralFixtures as fixtures } from "./GeneralLiteralFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";

const preset = "resumable-byte-transfer";
test("byte transfer declares full counters, repeated units and enabled literal offsets", () => {
  const input = stockContracts[preset].defaultInput;
  const slots = fixtures.slots(preset, input);
  assert.deepEqual(
    slots.map((slot) => {
      return slot.slotId;
    }),
    [
      "file.label",
      "labels.retry",
      "labels.confirmed",
      "labels.remaining",
      "counters.confirmed",
      "counters.remaining",
      "labels.unit.confirmed",
      "labels.unit.remaining",
      "chunks.0.offset",
      "chunks.1.offset",
      "chunks.2.offset",
    ],
  );
  assert.deepEqual(
    slots.find((slot) => {
      return slot.slotId === "counters.confirmed";
    })?.envelopeTexts,
    ["0 / 1200", "400 / 1200", "800 / 1200", "1200 / 1200"],
  );
  assert.equal(
    fixtures.slots(preset, { ...input, showOffsets: false }).length,
    8,
  );
});

test("byte transfer shipped fixtures retain Classic and report explicit curated outcomes", () => {
  for (const fixture of stockContracts[preset].fixtures) {
    assert.equal(
      fixtures.report(preset, fixture.input, getChartSource("arial")).ok,
      true,
      fixture.id,
    );
    for (const font of ["figtreeStudio", "inter", "jetbrainsMono"]) {
      const report = fixtures.report(
        preset,
        fixture.input,
        getChartSource(font),
      );
      assert.equal(
        report.ok,
        true,
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
    }
  }
});
test("byte transfer checked drawing uses exact intrinsic runs at setup, interruption and completion", () => {
  const input = stockContracts[preset].defaultInput;
  for (const font of ["figtreeStudio", "inter", "jetbrainsMono"]) {
    const source = getChartSource(font);
    const theme = makeResolvedVideoThemeFromSource(source);
    const motion = makeVideoMotionFromTokens(theme.semantic.motion);
    const slots = fixtures.slots(preset, input, source);
    for (const frame of [0, 35, 62, 85, 114, 150, 179]) {
      const transfer = getByteTransferFromFrame({ input, motion, frame });
      const markup = fixtures.render(preset, input, source, frame);
      assert.equal((markup.match(/<text\b/g) ?? []).length, slots.length);
      for (const slot of slots) {
        const text =
          slot.slotId === "counters.confirmed"
            ? `${transfer.confirmed} / ${input.file.sizeBytes}`
            : slot.slotId === "counters.remaining"
              ? String(transfer.remaining)
              : slot.text;
        const measured = getStockTextLayoutFromSlot({ ...slot, text });
        assert.ok(measured.ok, JSON.stringify(measured));
        assertGeospatialSlotPaint(measured.value, markup);
      }
    }
  }
});
test("byte transfer preserves all reachable pending states and conditionally omits offsets", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    acknowledgedBytes: 0,
    finalOutcome: "still-pending" as const,
    showOffsets: false,
  };
  const slots = fixtures.slots(preset, input);
  assert.deepEqual(
    slots.find((slot) => {
      return slot.slotId === "counters.confirmed";
    })?.envelopeTexts,
    ["0 / 1200", "400 / 1200"],
  );
  assert.deepEqual(
    slots.find((slot) => {
      return slot.slotId === "counters.remaining";
    })?.envelopeTexts,
    ["1200", "800"],
  );
  assert.equal(
    fixtures.render(preset, input).includes("data-literal-value"),
    false,
  );
});
test("byte transfer actual role instances preserve normalized sources and Classic tracking admission", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    file: {
      ...stockContracts[preset].defaultInput.file,
      label: "a\tCafe\u0301 01 ␍",
    },
  };
  for (const font of ["figtreeStudio", "inter", "jetbrainsMono"]) {
    for (const weight of ["400", "500", "600", "700"]) {
      const source = GeneralFitTextFixtures.source(font, weight, 0.05);
      const report = fixtures.report(preset, input, source);
      assert.equal(report.ok, true, JSON.stringify(report.issues));
      const layout = report.layouts["file.label"];
      assert.ok(layout.profile === "generic");
      assert.equal(layout.style.font.fontId, font);
      assert.equal(layout.style.font.weight, Number(weight));
      assert.equal(layout.layout.lines[0].text, "A CAFÉ 01 ␍");
      assert.deepEqual(
        layout.layout.lines[0].run.graphemes.find((glyph) => {
          return glyph.text === "É";
        })?.end,
        7,
      );
      assert.equal(
        layout.layout.lines[0].run.graphemes.find((glyph) => {
          return glyph.text === "␍";
        })?.source.fontId,
        "controlSymbols",
      );
      assertGeospatialSlotPaint(layout, fixtures.render(preset, input, source));
    }
  }
  assert.equal(
    fixtures.report(
      preset,
      input,
      GeneralFitTextFixtures.source("arial", "700", 5),
    ).ok,
    true,
  );
  assert.equal(
    fixtures.report(
      preset,
      input,
      GeneralFitTextFixtures.source("inter", "700", 5),
    ).ok,
    false,
  );
});
test("byte transfer structural failures and missing glyphs retain source identities", () => {
  const input = stockContracts[preset].defaultInput;
  for (const invalid of [
    {},
    { ...input, acknowledgedBytes: 1 },
    { ...input, file: { ...input.file, label: "W".repeat(29) } },
  ]) {
    assert.throws(() => {
      return fixtures.slots(preset, invalid);
    });
  }
  const report = fixtures.report(preset, {
    ...input,
    labels: { ...input.labels, retry: "界" },
  });
  assert.deepEqual(
    report.issues.map((issue) => {
      return [issue.slotId, issue.reason];
    }),
    [["labels.retry", "unsupported-sequence"]],
  );
  assert.throws(() => {
    return fixtures.render(preset, {
      ...input,
      labels: { ...input.labels, retry: "界" },
    });
  }, /labels.retry/);
});
test("byte transfer keeps connector, rail and literal checkpoint neighbors in actual local geometry", () => {
  const input = stockContracts[preset].defaultInput;
  const source = getScopedVideoThemeSource({
    outer: getChartSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                stroke: { outline: 12, scale: 3 },
                text: { graphic: { data: { letterSpacing: 1.2 } } },
              },
            },
          },
        },
      ],
    },
  });
  const report = fixtures.report(
    preset,
    {
      ...input,
      file: { ...input.file, label: "A" },
      labels: { ...input.labels, retry: "W".repeat(24) },
    },
    source,
  );
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "labels.retry" && issue.reason === "height-overflow"
      );
    }),
    JSON.stringify(report.issues),
  );
});

test("byte transfer reserves the moving chunk's full travel hull above stationary offsets", () => {
  const input = stockContracts[preset].defaultInput;
  const source = GeneralFitTextFixtures.motionSource({
    easingProfile: "authored",
    travel: { easing: [0.3, -1, 0.7, 2] },
  });
  const report = fixtures.report(preset, input, source);
  assert.ok(
    report.issues.some((issue) => {
      return ["chunks.0.offset", "labels.confirmed"].includes(issue.slotId);
    }),
    JSON.stringify(report.issues),
  );
});

test("byte transfer rejects a chunk crossing headings even with offset labels disabled", () => {
  const input = { ...stockContracts[preset].defaultInput, showOffsets: false };
  const source = GeneralFitTextFixtures.motionSource({
    easingProfile: "authored",
    travel: { easing: [0.3, -1, 0.7, 2] },
  });
  const report = fixtures.report(preset, input, source);
  assert.ok(
    report.issues.some((issue) => {
      return issue.slotId === "labels.confirmed";
    }),
    JSON.stringify(report.issues),
  );
});

test("byte transfer same retry geometry passes Mono but fails the real Figtree boundary", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    file: { label: "A", sizeBytes: 2, chunkBytes: 1 },
    acknowledgedBytes: 0,
    showOffsets: false,
    labels: {
      confirmed: "A",
      remaining: "A",
      unit: "A",
      retry: "W".repeat(24),
    },
  };
  const source = (font: string) => {
    return getScopedVideoThemeSource({
      outer: getChartSource(font),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: {
                  text: { graphic: { data: { letterSpacing: 2.2 } } },
                },
              },
            },
          },
        ],
      },
    });
  };
  assert.equal(
    fixtures.report(preset, input, source("jetbrainsMono")).ok,
    true,
  );
  assert.deepEqual(
    fixtures
      .report(preset, input, source("figtreeStudio"))
      .issues.map((issue) => {
        return [issue.slotId, issue.reason];
      }),
    [["labels.retry", "line-overflow"]],
  );
  assert.throws(() => {
    return renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source: source("figtreeStudio"),
        element: "none",
        children: createElement(ResumableByteTransfer, {
          id: "byte-boundary",
          input,
          frame: 150,
          accent: "red",
        }),
      }),
    );
  }, /labels.retry/);
});
