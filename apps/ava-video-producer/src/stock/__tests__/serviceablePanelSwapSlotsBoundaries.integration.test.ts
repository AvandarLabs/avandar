/** Serviceable Panel Swap face, corner, latch, tray, and clearance bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PanelJigTableWeaveFixtures as fixtures } from "./PanelJigTableWeaveFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ServiceablePanelSwap/ServiceablePanelSwap.schema";

const preset = "serviceable-panel-swap";

function _hasIssue(
  report: TextFitReport,
  slotId: string,
  reason: string,
): boolean {
  return report.issues.some((issue) => {
    return issue.slotId === slotId && issue.reason === reason;
  });
}

function _getBounds(
  input: Input,
  source: VideoThemeSource,
  slotId: string,
): StockTextRectangle {
  const slot = fixtures.slots(preset, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

function _patchCornerScale(scale: number): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    patch: {
      radius: { xl: "24px" },
      other: {
        video: {
          atomic: {
            multiplier: { selected: scale },
            strokeWidth: { text: 12 },
          },
          semantic: {
            corner: {
              panel: "$radius.xl",
              scale: "$atomic.multiplier.selected",
            },
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.regular",
                  lineHeight: "$lineHeights.selected",
                  stroke: "$atomic.strokeWidth.text",
                  color: "$color.text",
                },
              },
            },
          },
        },
      },
    },
  });
}

function _patchHeavyTrayStroke(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: {
            strokeWidth: { max: 12 },
            multiplier: { triple: 3 },
          },
          semantic: {
            stroke: {
              default: "$atomic.strokeWidth.max",
              scale: "$atomic.multiplier.triple",
            },
          },
        },
      },
    },
  });
}

test("serviceable panel swap admits JetBrains Mono and rejects Inter on the same whole caption face boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    labels: {
      ...base.labels,
      whole: "WWWWWWWW WWWWWWWW WWWWWWWW WWWWWWWWW",
    },
  };
  const monoSource = fixtures.theme("jetbrainsMono");
  const interSource = fixtures.theme("inter");
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "labels.whole", "height-overflow") &&
      _hasIssue(interReport, "workerLabel", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /labels\.whole|workerLabel/);
});

test("serviceable panel swap enforces additive module and enclosing console corner insets", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    modules: [
      base.modules[0],
      base.modules[1],
      { ...base.modules[2], label: "WWWWWW WWWWWW WWWWWW" },
    ],
  };
  const squareSource = _patchCornerScale(0);
  const roundedSource = _patchCornerScale(3);
  const squareReport = fixtures.report(preset, boundaryInput, squareSource);
  assert.equal(squareReport.ok, true, JSON.stringify(squareReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, squareSource, 150);
  });
  const squareOuter = _getBounds(
    boundaryInput,
    squareSource,
    "modules.2.label",
  );
  const roundedOuter = _getBounds(
    boundaryInput,
    roundedSource,
    "modules.2.label",
  );
  assert.ok(
    roundedOuter.x > squareOuter.x &&
      roundedOuter.x + roundedOuter.width < squareOuter.x + squareOuter.width,
    "scaled module and enclosure corners shrink rightmost seated module available width additively",
  );
  const roundedReport = fixtures.report(preset, boundaryInput, roundedSource);
  assert.equal(roundedReport.ok, false);
  assert.ok(
    _hasIssue(roundedReport, "modules.2.label", "word-overflow"),
    JSON.stringify(roundedReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, roundedSource, 150);
  }, /modules\.2\.label/);
});

test("serviceable panel swap enforces obstacle-free vertical clearance between whole caption and worker label", () => {
  const base = stockContracts[preset].defaultInput;
  const stackedInput: Input = {
    ...base,
    labels: {
      ...base.labels,
      whole: "WWWWWWW WWWWWWW WWWWWWW",
    },
  };
  const compactSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 700,
    letterSpacing: 0.3,
  });
  const tallSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.3,
    weight: 700,
    letterSpacing: 0.3,
  });
  const passReport = fixtures.report(preset, stackedInput, compactSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  const failReport = fixtures.report(preset, stackedInput, tallSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "labels.whole", "height-overflow") &&
      _hasIssue(failReport, "workerLabel", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, stackedInput, tallSource, 150);
  }, /labels\.whole|workerLabel/);
});

test("serviceable panel swap tightens example footer against scaled tray stroke and worker label against open slot-0 latch", () => {
  const base = stockContracts[preset].defaultInput;
  const baseSource = fixtures.theme("inter");
  const heavySource = _patchHeavyTrayStroke();
  assert.equal(fixtures.report(preset, base, baseSource).ok, true);
  const baseExample = _getBounds(base, baseSource, "labels.example");
  const heavyExample = _getBounds(base, heavySource, "labels.example");
  assert.ok(
    heavyExample.y > baseExample.y && Math.abs(heavyExample.y - 576) < 1e-6,
    `expected example top ${heavyExample.y} to match heavy tray bottom 576`,
  );
  const heavyReport = fixtures.report(preset, base, heavySource);
  assert.equal(heavyReport.ok, false);
  assert.ok(
    _hasIssue(heavyReport, "labels.example", "height-overflow"),
    JSON.stringify(heavyReport.issues),
  );

  const slotZeroInput: Input = {
    ...stockContracts[preset].fixtures[3].input,
    workerLabel: "WWWWWWWWW WWWWWWWWWW",
  };
  const slotZeroControl = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.3,
  });
  assert.equal(
    fixtures.report(preset, slotZeroInput, slotZeroControl).ok,
    true,
  );
  const slotZeroTall = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.3,
  });
  const latchFail = fixtures.report(preset, slotZeroInput, slotZeroTall);
  assert.equal(latchFail.ok, false);
  assert.ok(
    _hasIssue(latchFail, "workerLabel", "height-overflow"),
    JSON.stringify(latchFail.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, slotZeroInput, slotZeroTall, 78);
  }, /workerLabel/);
});
