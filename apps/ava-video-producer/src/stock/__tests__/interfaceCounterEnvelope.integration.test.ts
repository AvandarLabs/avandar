import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getUnionFromBounds } from "../../textMetrics/getUnionFromBounds";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getInterfaceCounterEnvelope } from "../presets/legacy/getInterfaceCounterEnvelope";
import { stockContracts } from "../registry/stockContracts";
import { getRenderedTextFitReport } from "../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { getInterfaceSource, renderInterface } from "./interfaceSlots.fixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
} from "../contracts/stockTextLayout/stockTextLayout.types";

type CounterPreset = "dot-matrix" | "status-cycle";
type ResolvedTheme = ReturnType<typeof makeResolvedVideoThemeFromSource>;

function _collectCounterSlots(
  preset: CounterPreset,
  outerSource: VideoThemeSource,
): TextSlot[] {
  const slots: TextSlot[] = [];
  getRenderedTextFitReport({
    request: { preset, schemaVersion: 1 },
    outerSource,
    frames: [85],
    onSlot: (slot) => {
      slots.push(slot);
    },
  });
  return slots;
}

function _makeCounterSource(font: string, tracking: number): VideoThemeSource {
  const text = { letterSpacing: tracking, figures: "tabular-nums" };
  return getScopedVideoThemeSource({
    outer: getInterfaceSource(font),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                motion: {
                  reveal: { easing: [0.3, -1, 0.6, 2] },
                  travel: { easing: [0.3, -1, 0.6, 2] },
                },
                text: { graphic: { figure: text, footnote: text } },
              },
            },
          },
        },
      ],
    },
  });
}

function _getExhaustiveCounterLayouts({
  slot,
  maximum,
  unit,
}: Readonly<{ slot: SingleLineTextSlot; maximum: number; unit: string }>) {
  return Array.from({ length: maximum * 3 + 1 }, (_, index) => {
    const measured = getStockTextLayoutFromSlot({
      ...slot,
      text: `${index - maximum}${unit}`,
      envelopeTexts: undefined,
    });
    assert.ok(measured.ok && measured.value.profile === "generic");
    return measured.value.layout;
  });
}

function _assertCounterEnvelope({
  slot,
  preset,
  theme,
}: Readonly<{
  slot: SingleLineTextSlot;
  preset: CounterPreset;
  theme: ResolvedTheme;
}>): void {
  const maximum = preset === "dot-matrix" ? 64 : 100;
  const unit = preset === "dot-matrix" ? "" : "%";
  const envelopeTexts = getInterfaceCounterEnvelope({
    slot,
    theme,
    maximum,
    kind: preset === "dot-matrix" ? "reveal" : "travel",
    unit,
  });
  assert.ok(envelopeTexts && envelopeTexts.length <= 64);
  const result = getStockTextLayoutFromSlot({ ...slot, envelopeTexts });
  assert.ok(result.ok && result.value.profile === "generic");
  const exhaustive = _getExhaustiveCounterLayouts({ slot, maximum, unit });
  assert.deepEqual(
    result.value.envelope?.bounds,
    getUnionFromBounds(
      exhaustive.map((layout) => {
        return layout.bounds;
      }),
    ),
  );
  assert.deepEqual(
    result.value.envelope?.inkBounds,
    getUnionFromBounds(
      exhaustive.flatMap((layout) => {
        return layout.inkBounds ? [layout.inkBounds] : [];
      }),
    ) ?? undefined,
  );
}

function _checkPaintedCounter(
  preset: CounterPreset,
  source: VideoThemeSource,
): void {
  const theme = makeResolvedVideoThemeFromSource(source);
  const slotId = preset === "dot-matrix" ? "selectedCount" : "progress";
  const slot = _collectCounterSlots(preset, source).find(
    propEq("slotId", slotId),
  );
  assert.ok(slot?.policy === "single-line");
  (["start", "middle", "end"] as const).forEach((anchor) => {
    _assertCounterEnvelope({
      preset,
      theme,
      slot: {
        ...slot,
        anchor,
        width: 10000,
        availableBounds: { x: -10000, y: -1000, width: 20000, height: 2000 },
      },
    });
  });
}

["figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
  test(`${font} numeric witnesses cover exhaustive signed states and anchored ink`, () => {
    [-0.2, 0, 0.1].forEach((tracking) => {
      const source = _makeCounterSource(font, tracking);
      _checkPaintedCounter("dot-matrix", source);
      _checkPaintedCounter("status-cycle", source);
    });
  });
});

test("status travel overshoot remains painted while its full envelope is reserved", () => {
  const source = getScopedVideoThemeSource({
    outer: getInterfaceSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: { motion: { travel: { easing: [0.3, 2, 0.6, 2] } } },
            },
          },
        },
      ],
    },
  });
  const input = stockContracts["status-cycle"].defaultInput;
  const report = getRenderedTextFitReport({
    request: { preset: "status-cycle", input, schemaVersion: 1 },
    outerSource: source,
  });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const markup = renderInterface("status-cycle", input, source, 85);
  const percent = Number(markup.match(/aria-label="(\d+)%"/)?.[1]);
  assert.ok(percent > 100);
});

test("bounded counter witness cache isolates callers and invalidates actual metric inputs", () => {
  const source = getInterfaceSource();
  const theme = makeResolvedVideoThemeFromSource(source);
  const slots = _collectCounterSlots("dot-matrix", source);
  const slot = slots.find(propEq("slotId", "selectedCount"));
  assert.ok(slot && slot.policy === "single-line");
  const options = { slot, theme, maximum: 64, kind: "reveal" as const };
  const first = getInterfaceCounterEnvelope(options);
  assert.ok(first);
  const expected = [...first];
  first[0] = "corrupted caller";
  assert.deepEqual(getInterfaceCounterEnvelope(options), expected);
  assert.deepEqual(getInterfaceCounterEnvelope({ ...options, maximum: 0 }), [
    "0",
  ]);
  assert.deepEqual(
    getInterfaceCounterEnvelope({ ...options, maximum: 0, unit: "%" }),
    ["0%"],
  );
  const styled = {
    ...slot,
    fontSize: 200,
    role: { ...slot.role, letterSpacing: -0.5 },
  };
  const changed = getInterfaceCounterEnvelope({ ...options, slot: styled });
  assert.notDeepEqual(changed, expected);
  assert.deepEqual(getInterfaceCounterEnvelope(options), expected);
});
