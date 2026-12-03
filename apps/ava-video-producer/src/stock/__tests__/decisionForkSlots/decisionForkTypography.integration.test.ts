import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getTextFitReportFromContent } from "../../contracts/stockTextLayout/getTextFitReportFromContent";
import { DecisionForkPaintAssertions } from "./DecisionForkPaintAssertions";
import { DecisionForkTestFixtures } from "./DecisionForkTestFixtures";

const {
  contract: CONTRACT,
  slots: _slots,
  render: _render,
  gapSource: _gapSource,
} = DecisionForkTestFixtures;
const { assertPaint: _assertPaint } = DecisionForkPaintAssertions;

test("preserved tokens reject an indivisible glyph wider than its wrapping budget", () => {
  const slot = _slots()[2];
  const measured = getStockTextLayoutFromSlot({
    ...slot,
    text: "W",
    width: 1,
    availableBounds: undefined,
  });
  assert.equal(measured.ok, false);
  if (!measured.ok) {
    assert.equal(measured.issues[0].reason, "word-overflow");
  }
});

test("empty generic fork text has zero geometry", () => {
  const slot = _slots()[2];
  const measured = getStockTextLayoutFromSlot({
    ...slot,
    text: "",
    availableBounds: undefined,
  });
  assert.ok(measured.ok);
  assert.equal(measured.value.width, 0);
  assert.equal(measured.value.height, 0);
});

test("scoped choice typography preserves source whitespace, NFC ranges, expansion, figures and fallback", () => {
  const source = getScopedVideoThemeSource({
    outer: _gapSource("figtreeStudio", 12),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: {
                  graphic: {
                    body: { family: "courier" },
                    choice: {
                      family: "inter",
                      weight: "700",
                      letterSpacing: 0.1,
                      transform: "uppercase",
                      numeric: "tabular-nums",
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
  const input = {
    ...CONTRACT.defaultInput,
    branches: CONTRACT.defaultInput.branches.map((branch, index) => {
      return index
        ? branch
        : { ...branch, condition: "  ße\u0301 01 ␍  end  " };
    }),
  };
  const report = _assertPaint(input, "figtreeStudio", source);
  const value = report.layouts["branches.0.condition"];
  assert.ok(value.profile === "generic");
  assert.equal(
    value.layout.lines
      .map(({ run }) => {
        return run.text;
      })
      .join(""),
    "  SSÉ 01 ␍  END  ",
  );
  assert.equal(value.style.figures, "tabular");
  const glyphs = value.layout.lines.flatMap(({ run }) => {
    return run.graphemes;
  });
  assert.deepEqual(
    glyphs
      .filter(({ text }) => {
        return text === "S";
      })
      .map(({ start, end }) => {
        return [start, end];
      }),
    [
      [2, 3],
      [2, 3],
    ],
  );
  assert.deepEqual(
    glyphs
      .filter(({ text }) => {
        return text === "É";
      })
      .map(({ start, end }) => {
        return [start, end];
      }),
    [[3, 5]],
  );
  assert.equal(
    glyphs.find(({ text }) => {
      return text === "␍";
    })?.source.fontId,
    "controlSymbols",
  );
  assert.equal(value.slot.fontSize, 17);
});

test("long whole graphemes split without changing authored order or UTF16 identity", () => {
  const text = `${"W".repeat(11)}e\u0301${"W".repeat(11)}`;
  const input = {
    ...CONTRACT.defaultInput,
    branches: CONTRACT.defaultInput.branches.map((branch, index) => {
      return index ? branch : { ...branch, condition: text };
    }),
  };
  const report = _assertPaint(input);
  const value = report.layouts["branches.0.condition"];
  assert.ok(value.profile === "generic");
  assert.ok(value.layout.lines.length > 1);
  assert.equal(
    value.layout.lines
      .map(({ run }) => {
        return run.text;
      })
      .join(""),
    text.normalize("NFC"),
  );
  assert.deepEqual(
    value.layout.lines
      .flatMap(({ run }) => {
        return run.graphemes;
      })
      .filter(({ text: glyph }) => {
        return glyph === "é";
      })
      .map(({ start, end }) => {
        return [start, end];
      }),
    [[11, 13]],
  );
});

test("unsupported long graphemes name the original branch field and source interval", () => {
  const input = {
    ...CONTRACT.defaultInput,
    branches: CONTRACT.defaultInput.branches.map((branch, index) => {
      return index ? branch : { ...branch, condition: "abc 👩‍🔬" };
    }),
  };
  const report = getTextFitReportFromContent({
    item: "decision-fork",
    revision: 0,
    slots: _slots(input, "figtreeStudio", _gapSource()),
  });
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some(({ slotId, start, end, reason }) => {
      return (
        slotId === "branches.0.condition" &&
        start === 4 &&
        end === 9 &&
        reason === "unsupported-sequence"
      );
    }),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return _render(input, "figtreeStudio", 150, _gapSource());
  }, /branches.0.condition/);
});

test("Classic raw secondary labels retain authored paragraph whitespace while generic reports it", () => {
  const input = {
    ...CONTRACT.defaultInput,
    scenarioLabel: "A\nB\t C",
    selectionLabel: "D\r\nE",
  };
  const classic = getTextFitReportFromContent({
    item: "decision-fork",
    revision: 0,
    slots: _slots(input, "arial"),
  });
  assert.equal(classic.ok, true, JSON.stringify(classic.issues));
  assert.ok(_render(input, "arial").includes("A\nB\t C"));
  const generic = getTextFitReportFromContent({
    item: "decision-fork",
    revision: 0,
    slots: _slots(input, "figtreeStudio", _gapSource()),
  });
  assert.equal(generic.ok, false);
  assert.ok(
    generic.issues.some(({ slotId, field }) => {
      return slotId === "scenarioLabel" && field === "single-line";
    }),
  );
});

test("missing glyph failures retain the source field, codepoint and exact original interval", () => {
  const input = {
    ...CONTRACT.defaultInput,
    branches: CONTRACT.defaultInput.branches.map((branch, index) => {
      return index ? branch : { ...branch, condition: "A\u0378" };
    }),
  };
  const report = getTextFitReportFromContent({
    item: "decision-fork",
    revision: 0,
    slots: _slots(input, "figtreeStudio", _gapSource()),
  });
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some(({ slotId, reason, codepoint, start, end }) => {
      return (
        slotId === "branches.0.condition" &&
        reason === "missing-glyph" &&
        codepoint === 0x0378 &&
        start === 1 &&
        end === 2
      );
    }),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return _render(input, "figtreeStudio", 150, _gapSource());
  }, /branches.0.condition: missing-glyph/);
});

test("literal-spacing slots reject nonfinite or negative authored line gaps in both profiles", () => {
  ["arial", "figtreeStudio"].forEach((font) => {
    const slot = _slots(CONTRACT.defaultInput, font)[0];
    assert.ok(slot.policy !== "single-line");
    [Number.NaN, -1].forEach((lineGap) => {
      const measured = getStockTextLayoutFromSlot({
        ...slot,
        preserveTokens: { lineGap },
      });
      assert.equal(measured.ok, false);
      if (!measured.ok) {
        assert.equal(measured.issues[0].field, "preserveTokens.lineGap");
      }
    });
  });
});

test("generic fork tabs preserve literal source identity and measured following-glyph positions", () => {
  const text = "  A\tB  ";
  const input = {
    ...CONTRACT.defaultInput,
    branches: CONTRACT.defaultInput.branches.map((branch, index) => {
      return index ? branch : { ...branch, condition: text };
    }),
  };
  const report = _assertPaint(input);
  const value = report.layouts["branches.0.condition"];
  assert.ok(value.profile === "generic");
  assert.equal(
    value.layout.lines
      .map(({ run }) => {
        return run.text;
      })
      .join(""),
    text,
  );
  assert.deepEqual(
    value.layout.lines
      .flatMap(({ run }) => {
        return run.graphemes;
      })
      .filter(({ text: glyph }) => {
        return glyph === "\t";
      })
      .map(({ start, end }) => {
        return [start, end];
      }),
    [[3, 4]],
  );
});
