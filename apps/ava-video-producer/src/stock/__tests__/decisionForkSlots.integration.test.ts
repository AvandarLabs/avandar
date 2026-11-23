import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { parseStockInput } from "../contracts/parseStockInput/parseStockInput";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { DecisionBranches } from "../presets/DecisionFork/DecisionBranches";
import { DecisionFork } from "../presets/DecisionFork/DecisionFork";
import {
  invalidInputs,
  decisionForkFixtures,
} from "../presets/DecisionFork/DecisionFork.fixtures";
import { DECISION_TIMING } from "../presets/DecisionFork/decisionGeometry";
import { DecisionOutcome } from "../presets/DecisionFork/DecisionOutcome/DecisionOutcome";
import { ForkLabel } from "../presets/DecisionFork/ForkLabel/ForkLabel";
import { getForkLabelLayout } from "../presets/DecisionFork/ForkLabel/getForkLabelLayout";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";

const CONTRACT = stockContracts["decision-fork"];
function _source(font: string) {
  return getScopedVideoThemeSource({
    outer: getChartSource(font),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: {
                  graphic: { question: { family: font, lineHeight: 1.5 } },
                },
              },
            },
          },
        },
      ],
    },
  });
}
function _slots(
  input: unknown = CONTRACT.defaultInput,
  font = "figtreeStudio",
  source = _source(font),
) {
  assert.ok(
    CONTRACT.textLayout,
    "Decision Fork must declare every painted string",
  );
  return CONTRACT.textLayout.getSlots({
    input,
    theme: makeResolvedVideoThemeFromSource(source),
    canvas: { width: 960, height: 600 },
  });
}
function _render(
  input = CONTRACT.defaultInput,
  font = "figtreeStudio",
  frame = 150,
  source = _source(font),
) {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(DecisionFork, {
        input,
        frame,
        accent: "#3caeff",
        id: "decision-fork",
      }),
    }),
  );
}
test("fork inventory keeps later selection and omits disabled outcomes with canonical source indices", () => {
  const input = { ...CONTRACT.defaultInput, showUnchosenOutcomes: false };
  const slots = _slots(input);
  assert.deepEqual(
    slots.map(({ slotId }) => {
      return slotId;
    }),
    [
      "prompt",
      "scenarioLabel",
      "branches.0.condition",
      "branches.1.condition",
      "branches.1.outcome",
      "branches.2.condition",
      "selectionLabel",
    ],
  );
  slots.forEach(({ slotId, fieldPath }) => {
    assert.equal(fieldPath.join("."), slotId);
  });
  assert.equal(_render(input, "arial", 0).includes(input.selectionLabel), true);
});
test("fork default question reports its authored baseline gap below the real font cell", () => {
  const report = getTextFitReportFromContent({
    item: "decision-fork",
    revision: 0,
    slots: _slots(),
  });
  assert.equal(report.ok, false);
  assert.deepEqual(
    report.issues.map(({ slotId, reason }) => {
      return [slotId, reason];
    }),
    [["prompt", "line-overlap"]],
  );
  assert.throws(() => {
    return _render();
  }, /decision-fork\/prompt: line-overlap/);
});

test("fork fixtures retain Classic admission and explicit curated baseline or coverage failures", () => {
  ["arial", "figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
    CONTRACT.fixtures.forEach(({ id, input }) => {
      const report = getTextFitReportFromContent({
        item: "decision-fork",
        revision: id,
        slots: _slots(input, font),
      });
      assert.equal(
        report.ok,
        font === "arial",
        `${font}/${id}: ${JSON.stringify(report.issues)}`,
      );
      if (font === "arial") {
        assert.doesNotThrow(() => {
          return _render(input, font);
        });
      } else if (id === "dense") {
        assert.ok(
          report.issues.some(({ reason }) => {
            return reason === "unsupported-sequence";
          }),
        );
      } else {
        assert.ok(
          report.issues.some(({ slotId, reason }) => {
            return slotId === "prompt" && reason === "line-overlap";
          }),
        );
      }
    });
  });
});

test("an explicit larger fork lineGap admits real generic defaults at fixed authored sizes", () => {
  ["figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
    const source = getScopedVideoThemeSource({
      outer: _source(font),
      inner: {
        patches: [
          { components: { DecisionFork: { defaultProps: { lineGap: 8 } } } },
        ],
      },
    });
    const report = getTextFitReportFromContent({
      item: "decision-fork",
      revision: 0,
      slots: _slots(CONTRACT.defaultInput, font, source),
    });
    assert.equal(report.ok, true, `${font}: ${JSON.stringify(report.issues)}`);
    assert.match(
      _render(CONTRACT.defaultInput, font, 150, source),
      /data-text-slot="prompt"/,
    );
  });
});

test("scenario paint reserves the stem's actual top through its independent rise", () => {
  const input = { ...CONTRACT.defaultInput, scenarioLabel: "gggg" };
  const source = getScopedVideoThemeSource({
    outer: _source("figtreeStudio"),
    inner: {
      patches: [
        {
          components: { DecisionFork: { defaultProps: { lineGap: 8 } } },
          other: {
            video: {
              semantic: { text: { graphic: { secondary: { size: 48 } } } },
            },
          },
        },
      ],
    },
  });
  const report = getTextFitReportFromContent({
    item: "decision-fork",
    revision: 0,
    slots: _slots(input, "figtreeStudio", source),
  });
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some(({ slotId, reason }) => {
      return slotId === "scenarioLabel" && reason === "height-overflow";
    }),
    JSON.stringify(report.issues),
  );
});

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

function _gapSource(font = "figtreeStudio", lineGap = 8) {
  return getScopedVideoThemeSource({
    outer: _source(font),
    inner: {
      patches: [
        { components: { DecisionFork: { defaultProps: { lineGap } } } },
      ],
    },
  });
}
function _decode(text: string): string {
  return text
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&#x27;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">");
}
function _assertPaint(
  input = CONTRACT.defaultInput,
  font = "figtreeStudio",
  source = _gapSource(font),
) {
  const report = getTextFitReportFromContent({
    item: "decision-fork",
    revision: 0,
    slots: _slots(input, font, source),
  });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  [0, 25, 98, 150, 179].forEach((frame) => {
    const markup = _render(input, font, frame, source);
    Object.values(report.layouts).forEach((value) => {
      const slotId = value.slot.slotId.replaceAll(".", "\\.");
      const texts = [
        ...markup.matchAll(
          new RegExp(
            `<text[^>]*data-text-slot="${slotId}"[^>]*>(.*?)</text>`,
            "gs",
          ),
        ),
      ];
      const joined = texts
        .map((match) => {
          return match[1];
        })
        .join("");
      assertGeospatialSlotPaint(
        value,
        `<text data-text-slot="${value.slot.slotId}">${joined}</text>`,
      );
    });
  });
  return report;
}

test("fork fixture paint matches full-state runs or names Circuit’s rounded-card boundary", () => {
  ["figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
    [
      ...CONTRACT.fixtures.filter(({ id }) => {
        return id !== "dense";
      }),
      ...decisionForkFixtures,
    ].forEach(({ id, input }) => {
      if (font === "jetbrainsMono" && id === "dense") {
        const report = getTextFitReportFromContent({
          item: "decision-fork",
          revision: 0,
          slots: _slots(input, font, _gapSource(font)),
        });
        assert.equal(report.ok, false);
        assert.ok(
          report.issues.some(({ slotId, reason }) => {
            return (
              slotId === "branches.0.outcome" && reason === "word-overflow"
            );
          }),
          JSON.stringify(report.issues),
        );
        assert.throws(() => {
          return _render(input, font, 150, _gapSource(font));
        }, /branches.0.outcome/);
      } else {
        _assertPaint(input, font);
      }
    });
  });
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
test("scoped Classic question, choice and secondary roles retain admission inside a curated parent", () => {
  const source = getScopedVideoThemeSource({
    outer: _source("figtreeStudio"),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: {
                  graphic: Object.fromEntries(
                    ["question", "choice", "secondary"].map((role) => {
                      return [
                        role,
                        { family: "arial", letterSpacing: 8, size: 60 },
                      ];
                    }),
                  ),
                },
              },
            },
          },
        },
      ],
    },
  });
  const slots = _slots(CONTRACT.defaultInput, "figtreeStudio", source);
  const report = getTextFitReportFromContent({
    item: "decision-fork",
    revision: 0,
    slots,
  });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const markup = _render(CONTRACT.defaultInput, "figtreeStudio", 150, source);
  assert.match(markup, /font-size="60"/);
  assert.doesNotMatch(markup, /data-text-slot=/);
  const generic = getScopedVideoThemeSource({
    outer: source,
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: {
                  graphic: Object.fromEntries(
                    ["question", "choice", "secondary"].map((role) => {
                      return [role, { family: "figtreeStudio" }];
                    }),
                  ),
                },
              },
            },
          },
        },
      ],
    },
  });
  const genericReport = getTextFitReportFromContent({
    item: "decision-fork",
    revision: 0,
    slots: _slots(CONTRACT.defaultInput, "figtreeStudio", generic),
  });
  assert.equal(genericReport.ok, false);
  assert.throws(() => {
    return _render(CONTRACT.defaultInput, "figtreeStudio", 150, generic);
  }, /decision-fork/);
});
test("structural parsing preserves independent defaults and every original semantic issue", () => {
  assert.deepEqual(
    parseStockInput({ preset: "decision-fork", rawInput: undefined }),
    CONTRACT.defaultInput,
  );
  assert.ok(CONTRACT.textLayout);
  [
    ...invalidInputs,
    { prompt: "Partial" },
    { ...CONTRACT.defaultInput, prompt: "W".repeat(53) },
  ].forEach((input) => {
    const original = CONTRACT.inputSchema.safeParse(input);
    const structural = CONTRACT.textLayout!.structuralSchema.safeParse(input);
    assert.ok(!original.success && !structural.success);
    assert.deepEqual(original.error.issues, structural.error.issues);
    assert.throws(() => {
      return _slots(input);
    });
  });
});

test("the actual fixed card admits Circuit wide glyphs while Grove needs a forbidden third baseline", () => {
  const input = {
    ...CONTRACT.defaultInput,
    branches: CONTRACT.defaultInput.branches.map((branch, index) => {
      return index ? branch : { ...branch, condition: `${"W".repeat(23)}g` };
    }),
  };
  const grove = getTextFitReportFromContent({
    item: "decision-fork",
    revision: 0,
    slots: _slots(input, "figtreeStudio", _gapSource()),
  });
  assert.equal(grove.ok, false);
  assert.ok(
    grove.issues.some(({ slotId, reason }) => {
      return slotId === "branches.0.condition" && reason === "height-overflow";
    }),
    JSON.stringify(grove.issues),
  );
  _assertPaint(input, "jetbrainsMono");
});
test("mixed Classic heading neighbors reject certification with canonical related identity", () => {
  const source = getScopedVideoThemeSource({
    outer: _gapSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: { graphic: { question: { family: "arial" } } },
              },
            },
          },
        },
      ],
    },
  });
  const report = getTextFitReportFromContent({
    item: "decision-fork",
    revision: 0,
    slots: _slots(CONTRACT.defaultInput, "figtreeStudio", source),
  });
  assert.equal(report.ok, false);
  assert.deepEqual(
    report.issues[0].relatedSlots?.map(({ slotId, fieldPath }) => {
      return [slotId, fieldPath];
    }),
    [["prompt", ["prompt"]]],
  );
  assert.equal(report.issues[0].field, "legacy-neighbor");
});
test("uncertified scale-arrival stem geometry stays explicit while Classic paints it unchanged", () => {
  ["figtreeStudio", "arial"].forEach((font) => {
    const source = getScopedVideoThemeSource({
      outer: _gapSource(font),
      inner: {
        patches: [
          {
            other: {
              video: { semantic: { motion: { entranceStyle: "scale" } } },
            },
          },
        ],
      },
    });
    const report = getTextFitReportFromContent({
      item: "decision-fork",
      revision: 0,
      slots: _slots(CONTRACT.defaultInput, font, source),
    });
    assert.equal(report.ok, font === "arial");
    if (font === "figtreeStudio") {
      assert.ok(
        report.issues.some(({ slotId, reason, field }) => {
          return (
            slotId === "scenarioLabel" &&
            reason === "unsupported-geometry" &&
            field === "motion.entranceStyle"
          );
        }),
      );
    } else {
      assert.match(
        _render(CONTRACT.defaultInput, font, 13, source),
        /transform-box:fill-box/,
      );
    }
  });
});
test("standalone fork size override, question role, fill and middle anchor use measured lines", () => {
  const source = _gapSource("inter");
  const text = "  Wide  words  ";
  const base = _slots(CONTRACT.defaultInput, "inter", source)[0];
  const slot = {
    ...base,
    text,
    x: 123,
    y: 45,
    fontSize: 20,
    width: 80,
    availableBounds: undefined,
  };
  const measured = getStockTextLayoutFromSlot(slot);
  assert.ok(measured.ok && measured.value.profile === "generic");
  const markup = renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(ForkLabel, {
        text,
        x: 123,
        y: 45,
        width: 80,
        size: 20,
        role: "question",
        fill: "#123456",
        slotId: "override",
      }),
    }),
  );
  assert.match(markup, /fill="#123456"/);
  const spans = [
    ...markup.matchAll(/<tspan x="([^"]+)" y="([^"]+)"[^>]*>(.*?)<\/tspan>/gs),
  ].map((match) => {
    return [Number(match[1]), Number(match[2]), _decode(match[3])];
  });
  assert.deepEqual(
    spans,
    measured.value.layout.lines.flatMap((line, index) => {
      return line.run.graphemes.map((glyph) => {
        return [
          123 - line.run.advance / 2 + glyph.x,
          45 + index * 28,
          glyph.text,
        ];
      });
    }),
  );
  assert.equal(
    measured.value.layout.lines
      .map(({ run }) => {
        return run.text;
      })
      .join(""),
    text,
  );
});

test("native gate stroke and outcome-card outline bound neighboring condition and selection ink", () => {
  const input = {
    ...CONTRACT.defaultInput,
    branches: CONTRACT.defaultInput.branches.map((branch, index) => {
      return index
        ? branch
        : { ...branch, condition: "W W W W W W W W W W W W" };
    }),
  };
  const source = getScopedVideoThemeSource({
    outer: _gapSource(),
    inner: {
      patches: [
        { components: { DecisionFork: { defaultProps: { gateWidth: 80 } } } },
      ],
    },
  });
  const report = getTextFitReportFromContent({
    item: "decision-fork",
    revision: 0,
    slots: _slots(input, "figtreeStudio", source),
  });
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some(({ slotId, reason }) => {
      return slotId === "branches.0.condition" && reason === "height-overflow";
    }),
    JSON.stringify(report.issues),
  );
  const large = getScopedVideoThemeSource({
    outer: _gapSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: { text: { graphic: { secondary: { size: 60 } } } },
            },
          },
        },
      ],
    },
  });
  const selection = getTextFitReportFromContent({
    item: "decision-fork",
    revision: 0,
    slots: _slots(CONTRACT.defaultInput, "figtreeStudio", large),
  });
  assert.ok(
    selection.issues.some(({ slotId, reason }) => {
      return slotId === "selectionLabel" && reason === "height-overflow";
    }),
    JSON.stringify(selection.issues),
  );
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

test("active text effects are named unsupported geometry while Classic retains its filter", () => {
  ["figtreeStudio", "arial"].forEach((font) => {
    const source = getScopedVideoThemeSource({
      outer: _gapSource(font),
      inner: {
        patches: [
          {
            other: {
              video: {
                atomic: {
                  textShadow: {
                    fork: { offsetX: 0, offsetY: 2, blur: 4, alpha: 0.5 },
                  },
                },
                semantic: {
                  text: {
                    graphic: {
                      choice: { textShadow: "$atomic.textShadow.fork" },
                    },
                  },
                },
              },
            },
          },
        ],
      },
    });
    const report = getTextFitReportFromContent({
      item: "decision-fork",
      revision: 0,
      slots: _slots(CONTRACT.defaultInput, font, source),
    });
    assert.equal(report.ok, font === "arial");
    if (font !== "arial") {
      assert.ok(
        report.issues.some(({ field, reason }) => {
          return reason === "unsupported-geometry" && field === "text-effect";
        }),
      );
    } else {
      assert.match(
        _render(CONTRACT.defaultInput, font, 150, source),
        /filter="url\(#stock-graphic-/,
      );
    }
  });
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

test("existing child props retain custom branch spacing and standalone outcomes without an index", () => {
  const branches = renderToStaticMarkup(
    createElement(DecisionBranches, {
      frame: 150,
      accent: "#3caeff",
      input: CONTRACT.defaultInput,
      branchSpacing: 100,
      selectedX: 77,
    }),
  );
  assert.match(branches, /<text x="90" y="321"[^>]*>Still exploring<\/text>/);
  const outcome = renderToStaticMarkup(
    createElement(DecisionOutcome, {
      frame: 150,
      accent: "#3caeff",
      branch: CONTRACT.defaultInput.branches[0],
      x: 100,
      isSelected: true,
      showUnchosenOutcomes: false,
    }),
  );
  assert.match(outcome, /<text x="100" y="449"[^>]*>Idea notebook<\/text>/);
});

test("rough card and stem boundaries name the actual authored geometry fields", () => {
  const source = getScopedVideoThemeSource({
    outer: _gapSource(),
    inner: {
      patches: [
        {
          components: {
            Edge: { defaultProps: { sketch: "$sketch.profile.rough" } },
          },
          other: {
            video: { semantic: { sketch: { box: "$sketch.profile.rough" } } },
          },
        },
      ],
    },
  });
  const report = getTextFitReportFromContent({
    item: "decision-fork",
    revision: 0,
    slots: _slots(CONTRACT.defaultInput, "figtreeStudio", source),
  });
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some(({ slotId, field, reason }) => {
      return (
        slotId === "scenarioLabel" &&
        field === "components.Edge.sketch" &&
        reason === "unsupported-geometry"
      );
    }),
  );
  assert.ok(
    report.issues.some(({ slotId, field, reason }) => {
      return (
        slotId === "branches.0.condition" &&
        field === "sketch.box" &&
        reason === "unsupported-geometry"
      );
    }),
  );
});

test("checked fork layout rejects another source slot identity", () => {
  const slot = _slots(CONTRACT.defaultInput, "figtreeStudio", _gapSource())[2];
  const options = {
    text: slot.text,
    x: slot.x,
    y: slot.y,
    role: "choice" as const,
    fontSize: slot.fontSize,
    width: slot.width,
    lineGap: 8,
    roleStyle: slot.role,
    context: slot,
    slotId: slot.slotId,
  };
  assert.equal(getForkLabelLayout(options).slot.slotId, "branches.0.condition");
  assert.throws(() => {
    return getForkLabelLayout({ ...options, slotId: "branches.1.condition" });
  }, /invalid-input slotContext/);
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

test("gate clearance follows the renderer's exact duration and list stagger at every tested tempo", () => {
  const input = {
    ...CONTRACT.defaultInput,
    branches: CONTRACT.defaultInput.branches.map((branch, index) => {
      return index === 2 ? { ...branch, condition: "W".repeat(24) } : branch;
    }),
  };
  [0.25, 0.5, 1, 2].forEach((tempo) => {
    [0.25, 1, 3].forEach((staggerScale) => {
      const source = getScopedVideoThemeSource({
        outer: _gapSource(),
        inner: {
          patches: [
            {
              components: { DecisionFork: { defaultProps: { gateWidth: 16 } } },
              other: {
                video: { semantic: { motion: { tempo, staggerScale } } },
              },
            },
          ],
        },
      });
      const theme = makeResolvedVideoThemeFromSource(source);
      const motion = makeVideoMotionFromTokens(theme.semantic.motion);
      const endFrame =
        DECISION_TIMING.conditionArrival +
        2 * motion.stagger.list +
        motion.entrance.duration;
      const report = getTextFitReportFromContent({
        item: "decision-fork",
        revision: 0,
        slots: _slots(input, "figtreeStudio", source),
      });
      assert.equal(
        report.ok,
        endFrame <= DECISION_TIMING.gateClose,
        `${tempo}/${staggerScale}/${endFrame}: ${JSON.stringify(report.issues)}`,
      );
    });
  });
});

test("all twelve admitted primary weights paint fork roles at their authored sizes", () => {
  ["figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
    ["400", "500", "600", "700"].forEach((weight) => {
      const source = getScopedVideoThemeSource({
        outer: _gapSource(font),
        inner: {
          patches: [
            {
              other: {
                video: {
                  semantic: {
                    text: {
                      graphic: Object.fromEntries(
                        ["question", "choice", "secondary"].map((role) => {
                          return [
                            role,
                            {
                              weight,
                              letterSpacing: 0.01,
                              numeric: "tabular-nums",
                            },
                          ];
                        }),
                      ),
                    },
                  },
                },
              },
            },
          ],
        },
      });
      _assertPaint(CONTRACT.defaultInput, font, source);
    });
  });
});
