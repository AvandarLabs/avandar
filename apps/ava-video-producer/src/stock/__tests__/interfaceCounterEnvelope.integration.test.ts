import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getUnionFromBounds } from "../../textMetrics/getUnionFromBounds";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getInterfaceCounterEnvelope } from "../presets/legacy/getInterfaceCounterEnvelope";
import { stockContracts } from "../registry/stockContracts";
import {
  getInterfaceSource,
  getInterfaceReport,
  renderInterface,
} from "./interfaceSlots.fixtures";

type ResolvedTheme = ReturnType<typeof makeResolvedVideoThemeFromSource>;
type CounterPreset = "dot-matrix" | "status-cycle";
type CounterAnchor = "start" | "middle" | "end";

function _createTrackingTheme(font: string, tracking: number) {
  const source = getScopedVideoThemeSource({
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
                text: {
                  graphic: {
                    figure: {
                      letterSpacing: tracking,
                      figures: "tabular-nums",
                    },
                    footnote: {
                      letterSpacing: tracking,
                      figures: "tabular-nums",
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
  return makeResolvedVideoThemeFromSource(source);
}

function _getCounterSlot(preset: CounterPreset, theme: ResolvedTheme) {
  const slotId = preset === "dot-matrix" ? "selectedCount" : "progress";
  const registered = stockContracts[preset].textLayout!.getSlots({
    input: stockContracts[preset].defaultInput,
    theme,
    canvas: { width: 960, height: 600 },
  });
  const original = registered.find((slot) => {
    return slot.slotId === slotId;
  });
  assert.ok(original && original.policy === "single-line");
  return original;
}

function _createAnchoredCounterSlot(
  original: ReturnType<typeof _getCounterSlot>,
  anchor: CounterAnchor,
) {
  return {
    ...original,
    anchor,
    width: 10000,
    availableBounds: {
      x: -10000,
      y: -1000,
      width: 20000,
      height: 2000,
    },
  };
}

function _getExhaustiveCounterLayouts(
  slot: ReturnType<typeof _createAnchoredCounterSlot>,
  maximum: number,
  unit: string,
) {
  return Array.from({ length: maximum * 3 + 1 }, (_, index) => {
    const measured = getStockTextLayoutFromSlot({
      ...slot,
      text: `${index - maximum}${unit}`,
      envelopeTexts: undefined,
    });
    if (!measured.ok || measured.value.profile !== "generic") {
      throw new Error("Expected generic counter layout");
    }
    return measured.value;
  });
}

function _assertAnchoredCounterEnvelope(
  original: ReturnType<typeof _getCounterSlot>,
  preset: CounterPreset,
  theme: ResolvedTheme,
  anchor: CounterAnchor,
) {
  const slot = _createAnchoredCounterSlot(original, anchor);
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
  const exhaustive = _getExhaustiveCounterLayouts(slot, maximum, unit);
  assert.deepEqual(
    result.value.envelope?.bounds,
    getUnionFromBounds(
      exhaustive.map((layout) => {
        return layout.layout.bounds;
      }),
    ),
  );
  assert.deepEqual(
    result.value.envelope?.inkBounds,
    getUnionFromBounds(
      exhaustive.flatMap((layout) => {
        return layout.layout.inkBounds ? [layout.layout.inkBounds] : [];
      }),
    ) ?? undefined,
  );
}

function _assertCounterPresetEnvelopes(
  theme: ResolvedTheme,
  preset: CounterPreset,
) {
  const original = _getCounterSlot(preset, theme);
  (["start", "middle", "end"] as const).forEach((anchor) => {
    _assertAnchoredCounterEnvelope(original, preset, theme, anchor);
  });
}

["figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
  test(`${font} numeric witnesses cover exhaustive signed states and anchored ink`, () => {
    [-0.2, 0, 0.1].forEach((tracking) => {
      const theme = _createTrackingTheme(font, tracking);
      (["dot-matrix", "status-cycle"] as const).forEach((preset) => {
        _assertCounterPresetEnvelopes(theme, preset);
      });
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
  const report = getInterfaceReport("status-cycle", input, source);
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const markup = renderInterface("status-cycle", input, source, 85);
  const percent = Number(markup.match(/aria-label="(\d+)%"/)?.[1]);
  assert.ok(percent > 100);
});

test("bounded counter witness cache isolates callers and invalidates actual metric inputs", () => {
  const theme = makeResolvedVideoThemeFromSource(getInterfaceSource());
  const slots = stockContracts["dot-matrix"].textLayout!.getSlots({
    input: stockContracts["dot-matrix"].defaultInput,
    theme,
    canvas: { width: 960, height: 600 },
  });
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
