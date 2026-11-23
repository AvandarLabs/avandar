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
    const input = structuredClone(stockContracts[preset].defaultInput);
    if ("heading" in input) {
      input.heading = "مرحبا";
    } else if ("words" in input) {
      input.words[0].word = "مرحبا";
    } else {
      input.states[2].detail = "مرحبا";
    }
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

test("fixed masks preserve positions and report the actual curated font boundary", () => {
  const input = {
    words: [{ word: "Make", accented: false }],
    showArrow: false,
  };
  const narrow = getInterfaceReport("word-reveal", input);
  assert.equal(narrow.ok, true);
  const slot = narrow.layouts["words.0.word"].slot;
  assert.ok(slot.policy === "single-line");
  assert.deepEqual(
    [slot.x, slot.y, slot.fontSize, slot.width, slot.availableBounds],
    [76, 263, 91, 232, { x: 74, y: 172, width: 232, height: 99 }],
  );
  const wide = getInterfaceReport(
    "word-reveal",
    input,
    getInterfaceSource("inter"),
  );
  assert.equal(wide.ok, false);
  assert.ok(
    wide.issues.some((issue) => {
      return (
        issue.slotId === "words.0.word" &&
        issue.availableWidth === 232 &&
        issue.requiredWidth === 241.8125
      );
    }),
  );
  assert.throws(() => {
    return renderInterface("word-reveal", input, getInterfaceSource("inter"));
  }, /words.0.word/);
});

test("short authored words pass every curated style without fitting or repositioning", () => {
  const input = {
    words: [
      { word: "A", accented: false },
      { word: "B", accented: true },
      { word: "C", accented: false },
    ],
    showArrow: false,
  };
  for (const font of ["figtreeStudio", "inter", "jetbrainsMono"]) {
    const source = getInterfaceSource(font);
    const report = getInterfaceReport("word-reveal", input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    assert.deepEqual(
      [0, 1, 2].map((index) => {
        const slot = report.layouts[`words.${index}.word`].slot;
        return [slot.x, slot.y, slot.fontSize, slot.width];
      }),
      [
        [76, 263, 91, 232],
        [329, 263, 91, 236],
        [72, 417, 137, 414],
      ],
    );
    assert.match(
      renderInterface("word-reveal", input, source),
      /data-text-slot="words.2.word"/,
    );
  }
});

test("disabled legends preserve classic admission and omit unused generic copy", () => {
  for (const label of ["WWWWWWWW", "漢漢漢漢漢漢漢漢"]) {
    const input = {
      ...stockContracts["dot-matrix"].defaultInput,
      showLegend: false,
      groups: [{ label, value: 25, selected: true }],
    };
    assert.equal(dotMatrixInputSchema.safeParse(input).success, false);
    assert.equal(dotMatrixStructuralInputSchema.safeParse(input).success, true);
    const classic = getInterfaceReport(
      "dot-matrix",
      input,
      getInterfaceSource("arial"),
    );
    assert.equal(classic.ok, false);
    assert.ok(
      classic.issues.some((issue) => {
        return issue.slotId === "groups.0.label";
      }),
    );
    const generic = getInterfaceReport("dot-matrix", input);
    assert.equal(generic.ok, true, JSON.stringify(generic.issues));
    assert.ok(
      !Object.keys(generic.layouts).some((id) => {
        return id.startsWith("groups.");
      }),
    );
    assert.doesNotMatch(
      renderInterface("dot-matrix", input),
      /data-text-slot="groups\./,
    );
  }
  const valid = {
    ...stockContracts["dot-matrix"].defaultInput,
    showLegend: false,
  };
  const classic = getInterfaceReport(
    "dot-matrix",
    valid,
    getInterfaceSource("arial"),
  );
  assert.equal(
    classic.layouts["groups.0.label"].slot.purpose,
    "classic-validation",
  );
  const mixed = getScopedVideoThemeSource({
    outer: getInterfaceSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: { text: { graphic: { caption: { family: "arial" } } } },
            },
          },
        },
      ],
    },
  });
  assert.equal(
    getInterfaceReport("dot-matrix", valid, mixed).layouts["groups.0.label"]
      .slot.purpose,
    "classic-validation",
  );
});

test("unbudgeted legacy raw roles remain valid at large sizes while generic rejects geometry", () => {
  for (const font of ["arial", "figtreeStudio"]) {
    const source = getScopedVideoThemeSource({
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

test("joined cohort legend measures actual font while preserving label-only classic boundaries", () => {
  for (const length of [7, 8]) {
    const input = {
      ...stockContracts["dot-matrix"].defaultInput,
      groups: [{ label: "W".repeat(length), value: 25, selected: true }],
    };
    assert.equal(dotMatrixInputSchema.safeParse(input).success, length === 7);
    const classic = getInterfaceReport(
      "dot-matrix",
      input,
      getInterfaceSource("arial"),
    );
    assert.equal(classic.ok, length === 7);
    if (!classic.ok) {
      assert.ok(
        classic.issues.some((issue) => {
          return (
            issue.slotId === "groups.0.legend" &&
            issue.availableWidth === 124 &&
            issue.requiredWidth === 136
          );
        }),
      );
    }
    const scoped = (font: string) => {
      return getScopedVideoThemeSource({
        outer: getInterfaceSource(font),
        inner: {
          patches: [
            {
              other: {
                video: {
                  semantic: { text: { graphic: { caption: { size: "26" } } } },
                },
              },
            },
          ],
        },
      });
    };
    const narrow = getInterfaceReport(
      "dot-matrix",
      input,
      scoped("jetbrainsMono"),
    );
    assert.equal(narrow.ok, true, JSON.stringify(narrow.issues));
    const legend = narrow.layouts["groups.0.legend"];
    assert.equal(legend.slot.text, `25 ${"W".repeat(length)}`);
    assert.equal(legend.slot.width, 173);
    if (length === 8) {
      const wide = getInterfaceReport("dot-matrix", input, scoped("inter"));
      assert.equal(wide.ok, false);
      assert.ok(
        wide.issues.some((issue) => {
          return (
            issue.slotId === "groups.0.legend" && issue.requiredWidth! > 173
          );
        }),
      );
      assert.doesNotThrow(() => {
        return renderInterface("dot-matrix", input, scoped("jetbrainsMono"));
      });
    }
  }
});

for (const preset of ["dot-matrix", "stagger-cards", "status-cycle"] as const) {
  test(`${preset} generic rough-box clearance stays explicitly unsupported`, () => {
    const source = getScopedVideoThemeSource({
      outer: getInterfaceSource(),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: {
                  sketch: {
                    box: { roughness: 2, bowing: 2, seed: 1, randomness: 1 },
                  },
                },
              },
            },
          },
        ],
      },
    });
    const report = getInterfaceReport(
      preset,
      stockContracts[preset].defaultInput,
      source,
    );
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return issue.reason === "unsupported-geometry";
      }),
    );
  });
}

test("repeated identical cards keep distinct stable field identities", () => {
  const card = stockContracts["stagger-cards"].defaultInput.cards[0];
  const input = {
    ...stockContracts["stagger-cards"].defaultInput,
    cards: [card, card],
  };
  const report = getInterfaceReport("stagger-cards", input);
  assert.equal(report.ok, true);
  assert.deepEqual(report.layouts["cards.0.label"].slot.fieldPath, [
    "cards",
    0,
    "label",
  ]);
  assert.deepEqual(report.layouts["cards.1.label"].slot.fieldPath, [
    "cards",
    1,
    "label",
  ]);
  assert.equal(report.layouts["cards.0.label"].slot.x, 86);
  assert.equal(report.layouts["cards.1.label"].slot.x, 370);
  const markup = renderInterface("stagger-cards", input);
  assert.match(markup, /data-text-slot="cards.0.label"/);
  assert.match(markup, /data-text-slot="cards.1.label"/);
});

test("status timeline labels cannot paint through their authored connectors", () => {
  const input = stockContracts["status-cycle"].defaultInput;
  const report = getInterfaceReport(
    "status-cycle",
    input,
    getInterfaceSource("jetbrainsMono"),
  );
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "states.1.timeline" &&
        issue.requiredWidth! >= 96 &&
        issue.availableWidth < 84
      );
    }),
  );
  assert.equal(
    getInterfaceReport("status-cycle", input, getInterfaceSource("arial")).ok,
    true,
  );
});

for (const preset of INTERFACE_PRESETS) {
  test(`${preset} active missing glyph retains a structured Node fit diagnostic`, () => {
    const input = structuredClone(stockContracts[preset].defaultInput);
    if ("heading" in input) {
      input.heading = "Ĕ";
    } else if ("words" in input) {
      input.words[0].word = "Ĕ";
    } else {
      input.states[2].detail = "Ĕ";
    }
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

test("repeated cohort legends stop before the next painted circle", () => {
  const source = getScopedVideoThemeSource({
    outer: getInterfaceSource("jetbrainsMono"),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: { text: { graphic: { caption: { size: "26" } } } },
            },
          },
        },
      ],
    },
  });
  const group = { label: "WWWWWWWW", value: 25, selected: true };
  const single = {
    ...stockContracts["dot-matrix"].defaultInput,
    groups: [group],
  };
  assert.equal(getInterfaceReport("dot-matrix", single, source).ok, true);
  const repeated = {
    ...single,
    groups: [group, { label: "b", value: 1, selected: false }],
  };
  const report = getInterfaceReport("dot-matrix", repeated, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "groups.0.legend" &&
        issue.field === "availableBounds" &&
        issue.requiredBounds!.xMax > 262
      );
    }),
  );
  const slots = stockContracts["dot-matrix"].textLayout!.getSlots({
    input: repeated,
    theme: makeResolvedVideoThemeFromSource(source),
    canvas: { width: 960, height: 600 },
  });
  const first = slots.find((slot) => {
    return slot.slotId === "groups.0.legend";
  });
  const last = slots.find((slot) => {
    return slot.slotId === "groups.1.legend";
  });
  assert.ok(first?.policy === "single-line" && last?.policy === "single-line");
  assert.deepEqual(
    [
      first.width,
      first.availableBounds!.width,
      last.width,
      last.availableBounds!.width,
    ],
    [173, 168, 173, 173],
  );
});

test("cohort count clearance begins beyond the actual divider outline", () => {
  for (const scale of [1, 2]) {
    const source = getScopedVideoThemeSource({
      outer: getInterfaceSource(),
      inner: {
        patches: [{ other: { video: { semantic: { stroke: { scale } } } } }],
      },
    });
    const input = stockContracts["dot-matrix"].defaultInput;
    const markup = renderInterface("dot-matrix", input, source);
    const divider = markup.match(/<path\b[^>]*d="M705 181 V450"[^>]*>/)?.[0];
    assert.ok(divider);
    const strokeWidth = Number(divider.match(/stroke-width="([^"]+)"/)?.[1]);
    assert.ok(strokeWidth > 0);
    const slots = stockContracts["dot-matrix"].textLayout!.getSlots({
      input,
      theme: makeResolvedVideoThemeFromSource(source),
      canvas: { width: 960, height: 600 },
    });
    const slot = slots.find((candidate) => {
      return candidate.slotId === "selectedCount";
    });
    assert.ok(slot?.policy === "single-line");
    assert.equal(slot.availableBounds!.x, 705 + strokeWidth / 2);
  }
});

for (const { font, color, fits } of [
  { font: "figtreeStudio", color: "#000000ff", fits: false },
  { font: "figtreeStudio", color: "#00000001", fits: false },
  { font: "figtreeStudio", color: "#00000000", fits: true },
  { font: "arial", color: "#000000ff", fits: true },
]) {
  test(`divider roughness and visible alpha preserve ${font}/${color} policy`, () => {
    const source = getScopedVideoThemeSource({
      outer: getInterfaceSource(font),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: {
                  color: { line: color },
                  sketch: {
                    shape: { roughness: 2, bowing: 2, seed: 1, randomness: 1 },
                  },
                },
              },
            },
          },
        ],
      },
    });
    const input = stockContracts["dot-matrix"].defaultInput;
    const report = getInterfaceReport("dot-matrix", input, source);
    assert.equal(report.ok, fits, JSON.stringify(report.issues));
    if (!fits) {
      assert.ok(
        report.issues.some((issue) => {
          return (
            issue.slotId === "selectedCount" &&
            issue.reason === "unsupported-geometry" &&
            issue.field === "sketch.shape"
          );
        }),
      );
    }
    const slots = stockContracts["dot-matrix"].textLayout!.getSlots({
      input,
      theme: makeResolvedVideoThemeFromSource(source),
      canvas: { width: 960, height: 600 },
    });
    const slot = slots.find((candidate) => {
      return candidate.slotId === "selectedCount";
    });
    assert.ok(slot?.policy === "single-line");
    if (color === "#00000000") {
      assert.equal(slot.availableBounds!.x, 705);
    }
  });
}
