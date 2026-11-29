import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { parseStockInput } from "../contracts/parseStockInput/parseStockInput";
import {
  dotMatrixInputSchema,
  dotMatrixStructuralInputSchema,
} from "../presets/DotMatrix/DotMatrix.schema";
import {
  statusCycleInputSchema,
  statusCycleStructuralInputSchema,
} from "../presets/StatusCycle/StatusCycle.schema";
import { stockContracts } from "../registry/stockContracts";
import {
  INTERFACE_PRESETS,
  getInterfaceReport,
  getInterfaceSource,
  renderInterface,
} from "./interfaceSlots.fixtures";

function _createOversizedFootnoteSource(font: string) {
  return getScopedVideoThemeSource({
    outer: getInterfaceSource(font),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: { text: { graphic: { footnote: { size: "200" } } } },
            },
          },
        },
      ],
    },
  });
}

function _createTextMutatedInput(
  preset: (typeof INTERFACE_PRESETS)[number],
  value: string,
) {
  const input = structuredClone(stockContracts[preset].defaultInput);
  if ("heading" in input) {
    input.heading = value;
  } else if ("words" in input) {
    input.words[0].word = value;
  } else {
    input.states[2].detail = value;
  }
  return input;
}

for (const preset of INTERFACE_PRESETS) {
  test(`${preset} preserves independent defaults and strict supplied structure`, () => {
    const theme = makeResolvedVideoThemeFromSource(getInterfaceSource());
    const capability = stockContracts[preset].textLayout!;
    assert.deepEqual(
      parseStockInput({ preset, theme }),
      stockContracts[preset].defaultInput,
    );
    assert.notEqual(
      parseStockInput({ preset, theme }),
      parseStockInput({ preset, theme }),
    );
    for (const input of [
      null,
      {},
      { ...stockContracts[preset].defaultInput, extra: true },
    ]) {
      assert.throws(() => {
        return parseStockInput({ preset, rawInput: input, theme });
      });
      assert.throws(() => {
        return capability.getSlots({
          input,
          theme,
          canvas: { width: 960, height: 600 },
        });
      });
    }
  });

  test(`${preset} generic unsupported script and narrow lineheight fail honestly`, () => {
    const input = _createTextMutatedInput(preset, "مرحبا");
    assert.equal(
      stockContracts[preset].textLayout!.structuralSchema.safeParse(input)
        .success,
      true,
    );
    const report = getInterfaceReport(preset, input);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return issue.reason === "unsupported-sequence";
      }),
    );
    assert.throws(() => {
      return renderInterface(preset, input, getInterfaceSource(), 0);
    }, /unsupported-sequence/);
    assert.equal(
      getInterfaceReport(
        preset,
        stockContracts[preset].defaultInput,
        getInterfaceSource("jetbrainsMono", 1.3),
      ).ok,
      false,
    );
  });

  test(`${preset} active missing glyph retains a structured Node fit diagnostic`, () => {
    const input = _createTextMutatedInput(preset, "Ĕ");
    const capability = stockContracts[preset].textLayout!;
    assert.equal(capability.structuralSchema.safeParse(input).success, true);
    const theme = makeResolvedVideoThemeFromSource(getInterfaceSource());
    assert.doesNotThrow(() => {
      capability.getSlots({
        input,
        theme,
        canvas: { width: 960, height: 600 },
      });
    });
    const report = getInterfaceReport(preset, input);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.reason === "missing-glyph" &&
          issue.codepoint === 276 &&
          issue.start === 0 &&
          issue.end === 1 &&
          issue.item === preset
        );
      }),
    );
    assert.throws(() => {
      return parseStockInput({ preset, rawInput: input, theme });
    }, /missing-glyph/);
  });
}

for (const total of [0, 101]) {
  test(`paired DotMatrix schemas retain cohort sum boundary ${total}`, () => {
    const input = {
      ...stockContracts["dot-matrix"].defaultInput,
      groups: [
        { label: "a", value: total ? 100 : 0, selected: true },
        { label: "b", value: total ? 1 : 0, selected: false },
      ],
    };
    for (const schema of [
      dotMatrixInputSchema,
      dotMatrixStructuralInputSchema,
    ]) {
      const result = schema.safeParse(input);
      assert.equal(result.success, false);
      if (!result.success) {
        assert.deepEqual(result.error.issues, [
          {
            code: "custom",
            path: ["groups"],
            message: "The cohort must contain 1 to 100 authored examples.",
          },
        ]);
      }
    }
  });
}

test("paired StatusCycle schemas retain exact minimum state spacing", () => {
  for (const spacing of [11, 12]) {
    const input = {
      ...stockContracts["status-cycle"].defaultInput,
      states: [
        { label: "a", detail: "a", at: 12 },
        { label: "b", detail: "b", at: 12 + spacing },
      ],
    };
    for (const schema of [
      statusCycleInputSchema,
      statusCycleStructuralInputSchema,
    ]) {
      const result = schema.safeParse(input);
      assert.equal(result.success, spacing === 12);
      if (!result.success) {
        assert.deepEqual(result.error.issues, [
          {
            code: "custom",
            path: ["states"],
            message:
              "States must arrive in authored order at least twelve frames apart.",
          },
        ]);
      }
    }
  }
});

test("unbudgeted legacy raw roles remain valid at large sizes while generic rejects geometry", () => {
  for (const font of ["arial", "figtreeStudio"]) {
    const source = _createOversizedFootnoteSource(font);
    const report = getInterfaceReport(
      "status-cycle",
      stockContracts["status-cycle"].defaultInput,
      source,
    );
    assert.equal(report.ok, font === "arial");
    if (font === "arial") {
      assert.match(
        renderInterface(
          "status-cycle",
          stockContracts["status-cycle"].defaultInput,
          source,
        ),
        /font-size="200"/,
      );
    } else {
      assert.ok(
        report.issues.some((issue) => {
          return issue.slotId === "displayCopy.runStatus";
        }),
      );
    }
  }
});

test("structural interfaces retain authored character limits", () => {
  const cases = [
    [
      "dot-matrix",
      { ...stockContracts["dot-matrix"].defaultInput, heading: "x".repeat(53) },
    ],
    [
      "stagger-cards",
      {
        ...stockContracts["stagger-cards"].defaultInput,
        cards: [
          { label: "x".repeat(15), detail: "ok", color: "$color.accent" },
        ],
      },
    ],
    [
      "word-reveal",
      { words: [{ word: "x".repeat(7), accented: false }], showArrow: false },
    ],
    [
      "status-cycle",
      {
        ...stockContracts["status-cycle"].defaultInput,
        states: [
          { label: "x".repeat(15), detail: "ok", at: 12 },
          { label: "ok", detail: "ok", at: 24 },
        ],
      },
    ],
  ] as const;
  for (const [preset, input] of cases) {
    assert.equal(
      stockContracts[preset].textLayout!.structuralSchema.safeParse(input)
        .success,
      false,
    );
  }
});
