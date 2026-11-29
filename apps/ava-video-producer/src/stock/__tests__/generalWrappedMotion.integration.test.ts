import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import {
  getGeneralSlots as _slots,
  renderGeneral as _render,
} from "./generalWrappedSlots.fixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";

test("overshooting conclusion ink cannot cross the visible premise heading", () => {
  const source = getScopedVideoThemeSource({
    outer: getChartSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                motion: {
                  easingProfile: "authored",
                  travel: { easing: [0.3, 2, 0.6, 2] },
                },
                text: {
                  graphic: { data: { lineHeight: 4.5, letterSpacing: 0.6 } },
                },
              },
            },
          },
        },
      ],
    },
  });
  const input = {
    ...stockContracts["argument-bridge"].defaultInput,
    premiseHeading: "W".repeat(42),
  };
  const report = getTextFitReportFromContent({
    item: "argument-bridge",
    revision: 0,
    slots: _slots("argument-bridge", input, "figtreeStudio", source),
  });
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "premiseHeading" && issue.reason === "height-overflow"
      );
    }),
  );
});
test("overshooting retired stamp clearance follows actual intersecting example ink", () => {
  const original = stockContracts["actor-attribution-split"].defaultInput;
  const input = {
    ...original,
    copy: { ...original.copy, example: "A".repeat(48) },
  };
  const source = getScopedVideoThemeSource({
    outer: getChartSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                motion: {
                  easingProfile: "authored",
                  travel: { easing: [0.3, 2, 0.6, 2] },
                },
              },
            },
          },
        },
      ],
    },
  });
  const report = getTextFitReportFromContent({
    item: "actor-attribution-split",
    revision: 0,
    slots: _slots("actor-attribution-split", input, "figtreeStudio", source),
  });
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "copy.example" && issue.field === "availableBounds"
      );
    }),
  );
});
test("uncertified rough actor outlines reject adjacent generic collaborator labels", () => {
  const source = getScopedVideoThemeSource({
    outer: getChartSource(),
    inner: {
      patches: [
        {
          other: {
            video: { semantic: { sketch: { shape: "$sketch.profile.rough" } } },
          },
        },
      ],
    },
  });
  const report = getTextFitReportFromContent({
    item: "actor-attribution-split",
    revision: 0,
    slots: _slots(
      "actor-attribution-split",
      stockContracts["actor-attribution-split"].defaultInput,
      "figtreeStudio",
      source,
    ),
  });
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "collaborators.0.label" &&
        issue.reason === "unsupported-geometry"
      );
    }),
  );
});

test("all twelve admitted primary instances paint attribution labels at checked authored sizes", () => {
  const original = stockContracts["actor-attribution-split"].defaultInput;
  const input = {
    ...original,
    copy: { ...original.copy, choice: "Choose accounts" },
  };
  for (const font of ["figtreeStudio", "inter", "jetbrainsMono"]) {
    for (const weight of ["400", "500", "600", "700"]) {
      const source = getScopedVideoThemeSource({
        outer: getChartSource(font),
        inner: {
          patches: [
            {
              other: {
                video: {
                  semantic: {
                    text: {
                      graphic: {
                        data: {
                          weight,
                          letterSpacing: 0.01,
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
      const report = getTextFitReportFromContent({
        item: "actor-attribution-split",
        revision: 0,
        slots: _slots("actor-attribution-split", input, font, source),
      });
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      const markup = _render(
        "actor-attribution-split",
        font,
        150,
        input,
        source,
      );
      assert.match(markup, new RegExp(`font-weight="${weight}"`));
      assert.equal((markup.match(/data-text-slot=/g) ?? []).length, 19);
    }
  }
});

test("repeated attribution paint points to actual source accounts after source reordering", () => {
  const original = stockContracts["actor-attribution-split"].defaultInput;
  const input = {
    ...original,
    accounts: [
      original.accounts[2],
      original.accounts[0],
      original.accounts[1],
    ],
    collaborators: [original.collaborators[1], original.collaborators[0]],
  };
  const slots = _slots("actor-attribution-split", input);
  for (const [id, index] of [
    ["collaborators.0.account", 0],
    ["collaborators.1.account", 2],
    ["accounts.shared.label", 1],
    ["events.0.account", 1],
    ["events.1.account", 1],
    ["events.2.account", 2],
    ["events.3.account", 0],
  ] as const) {
    const slot = slots.find((value) => {
      return value.slotId === id;
    })!;
    assert.deepEqual(slot.fieldPath, ["accounts", index, "label"]);
    assert.equal(slot.text, input.accounts[index].label);
  }
  const markup = _render(
    "actor-attribution-split",
    "figtreeStudio",
    119,
    input,
  );
  const report = getTextFitReportFromContent({
    item: "actor-attribution-split",
    revision: 0,
    slots,
  });
  assert.equal(report.ok, true);
  Object.values(report.layouts).forEach((layout) => {
    return assertGeospatialSlotPaint(layout, markup);
  });
});

test("certified argument labels paint their generic runs while the connector relation stays rejected", async () => {
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { VideoThemeProvider } =
    await import("../../videoTheme/VideoThemeProvider/VideoThemeProvider");
  const { makeResolvedVideoThemeFromSource } =
    await import("../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource");
  const { makeVideoMotionFromTokens } =
    await import("../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens");
  const { ArgumentTextSlots } =
    await import("../presets/ArgumentBridge/ArgumentTextSlots");
  const { PremiseHeading } =
    await import("../presets/ArgumentBridge/PremiseHeading");
  const { ArgumentPremise } =
    await import("../presets/ArgumentBridge/ArgumentPremise");
  const { ArgumentConclusion } =
    await import("../presets/ArgumentBridge/ArgumentConclusion");
  const input = stockContracts["argument-bridge"].defaultInput;
  for (const font of ["figtreeStudio", "inter", "jetbrainsMono"]) {
    const source = getChartSource(font);
    const theme = makeResolvedVideoThemeFromSource(source);
    const report = getTextFitReportFromContent({
      item: "argument-bridge",
      revision: 0,
      slots: _slots("argument-bridge", input, font, source),
    });
    assert.deepEqual(
      report.issues.map((issue) => {
        return issue.slotId;
      }),
      ["connectorText"],
    );
    for (const frame of [13, 85, 150]) {
      const children = [
        createElement(PremiseHeading, {
          key: "heading",
          frame,
          input,
          motion: makeVideoMotionFromTokens(theme.semantic.motion),
        }),
        ...input.premises.map((premise, index) => {
          return createElement(ArgumentPremise, {
            key: premise.id,
            frame,
            accent: "#3caeff",
            premise,
            index,
            count: input.premises.length,
            showSupport: input.showIndividualSupports,
            relationship: input.relationship,
          });
        }),
        createElement(ArgumentConclusion, {
          key: "conclusion",
          frame,
          input,
          accent: "#3caeff",
          id: "argument",
        }),
      ];
      const markup = renderToStaticMarkup(
        createElement(VideoThemeProvider, {
          source,
          element: "none",
          children: createElement(ArgumentTextSlots, { input, children }),
        }),
      );
      assert.equal((markup.match(/data-text-slot=/g) ?? []).length, 4);
      Object.values(report.layouts).forEach((layout) => {
        return assertGeospatialSlotPaint(layout, markup);
      });
    }
  }
});

test("a scoped Classic data override admits Argument within a curated parent theme", () => {
  const input = stockContracts["argument-bridge"].defaultInput;
  for (const font of ["figtreeStudio", "inter", "jetbrainsMono"]) {
    const source = getScopedVideoThemeSource({
      outer: getChartSource(font),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: { text: { graphic: { data: { family: "arial" } } } },
              },
            },
          },
        ],
      },
    });
    const report = getTextFitReportFromContent({
      item: "argument-bridge",
      revision: 0,
      slots: _slots("argument-bridge", input, font, source),
    });
    assert.equal(report.ok, true);
    assert.ok(
      Object.values(report.layouts).every((layout) => {
        return layout.profile === "classic";
      }),
    );
    const markup = _render("argument-bridge", font, 85, input, source);
    assert.match(markup, /font-family="Arial, sans-serif"/);
    assert.doesNotMatch(markup, /data-text-slot=/);
  }
});
