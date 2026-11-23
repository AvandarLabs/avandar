import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getScopedVideoThemeSource } from "../../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { parseStockInput } from "../../contracts/parseStockInput/parseStockInput";
import { getTextFitReportFromContent } from "../../contracts/stockTextLayout/getTextFitReportFromContent";
import { DecisionBranches } from "../../presets/DecisionFork/DecisionBranches";
import { invalidInputs } from "../../presets/DecisionFork/DecisionFork.fixtures";
import { DecisionOutcome } from "../../presets/DecisionFork/DecisionOutcome/DecisionOutcome";
import { getForkLabelLayout } from "../../presets/DecisionFork/ForkLabel/getForkLabelLayout";
import { DecisionForkTestFixtures } from "./DecisionForkTestFixtures";

const {
  contract: CONTRACT,
  source: _source,
  slots: _slots,
  render: _render,
  gapSource: _gapSource,
} = DecisionForkTestFixtures;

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
