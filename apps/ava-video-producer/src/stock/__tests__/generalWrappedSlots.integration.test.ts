import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import {
  GENERAL_WRAPPED_PRESETS as PRESETS,
  getGeneralSlots as _slots,
  renderGeneral as _render,
} from "./generalWrappedSlots.fixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";

test("general inventories retain every repeated source and opacity-hidden string", () => {
  assert.deepEqual(
    _slots(
      "actor-attribution-split",
      stockContracts["actor-attribution-split"].defaultInput,
    ).map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.ledger",
      "copy.shared",
      "copy.individual",
      "copy.choice",
      "copy.historyLimit",
      "copy.example",
      "collaborators.0.label",
      "collaborators.0.account",
      "collaborators.1.label",
      "collaborators.1.account",
      "accounts.shared.label",
      "events.0.label",
      "events.0.account",
      "events.1.label",
      "events.1.account",
      "events.2.label",
      "events.2.account",
      "events.3.label",
      "events.3.account",
    ],
  );
  assert.deepEqual(
    _slots(
      "argument-bridge",
      stockContracts["argument-bridge"].defaultInput,
    ).map((slot) => {
      return slot.slotId;
    }),
    [
      "premiseHeading",
      "premises.0.text",
      "premises.1.text",
      "connectorText",
      "conclusion",
    ],
  );
});
test("general defaults either match every generic line or reject the coexisting rising decoration", () => {
  for (const preset of PRESETS) {
    for (const font of ["figtreeStudio", "inter", "jetbrainsMono"]) {
      const slots = _slots(preset, stockContracts[preset].defaultInput, font);
      const report = getTextFitReportFromContent({
        item: preset,
        revision: 0,
        slots,
      });
      if (preset === "argument-bridge") {
        assert.equal(report.ok, false);
        assert.deepEqual(
          report.issues.map((issue) => {
            return [issue.slotId, issue.reason];
          }),
          [["connectorText", "height-overflow"]],
        );
        assert.throws(() => {
          return _render(preset, font);
        }, /argument-bridge\/connectorText/);
        continue;
      }
      assert.equal(
        report.ok,
        true,
        `${preset}/${font}:${JSON.stringify(report.issues)}`,
      );
      const markup = _render(preset, font);
      assert.equal((markup.match(/<text\b/g) ?? []).length, slots.length);
      Object.values(report.layouts).forEach((layout) => {
        return assertGeospatialSlotPaint(layout, markup);
      });
    }
  }
});

test("all shipped fixtures declare explicit Classic and curated outcomes", () => {
  for (const preset of PRESETS) {
    for (const font of ["arial", "figtreeStudio", "inter", "jetbrainsMono"]) {
      for (const fixture of stockContracts[preset].fixtures) {
        const slots = _slots(preset, fixture.input, font);
        const report = getTextFitReportFromContent({
          item: preset,
          revision: fixture.id,
          slots,
        });
        const supported =
          font === "arial" ||
          (preset === "actor-attribution-split" && fixture.id !== "dense");
        assert.equal(
          report.ok,
          supported,
          `${preset}/${font}/${fixture.id}:${JSON.stringify(report.issues)}`,
        );
        if (supported) {
          const markup = _render(preset, font, 150, fixture.input);
          assert.equal((markup.match(/<text\b/g) ?? []).length, slots.length);
          if (font !== "arial") {
            Object.values(report.layouts).forEach((layout) => {
              return assertGeospatialSlotPaint(layout, markup);
            });
          }
        } else {
          assert.throws(() => {
            return _render(preset, font, 150, fixture.input);
          }, new RegExp(preset));
          if (preset === "argument-bridge" && fixture.id === "dense") {
            assert.ok(
              report.issues.some((issue) => {
                return issue.reason === "unsupported-sequence";
              }),
            );
          } else {
            assert.ok(
              report.issues.some((issue) => {
                return (
                  issue.slotId ===
                  (preset === "argument-bridge"
                    ? "connectorText"
                    : "copy.choice")
                );
              }),
            );
          }
        }
      }
    }
  }
});

test("the real font boundary rejects wide Grove choice ink but admits Circuit at identical geometry", () => {
  const input = {
    ...stockContracts["actor-attribution-split"].defaultInput,
    copy: {
      ...stockContracts["actor-attribution-split"].defaultInput.copy,
      choice: "W".repeat(30),
    },
  };
  for (const font of ["figtreeStudio", "jetbrainsMono"]) {
    const report = getTextFitReportFromContent({
      item: "actor-attribution-split",
      revision: 0,
      slots: _slots("actor-attribution-split", input, font),
    });
    assert.equal(report.ok, font === "jetbrainsMono");
    if (font === "jetbrainsMono") {
      assert.doesNotThrow(() => {
        return _render("actor-attribution-split", font, 150, input);
      });
    } else {
      assert.deepEqual(
        report.issues.map((issue) => {
          return [issue.slotId, issue.reason];
        }),
        [["copy.choice", "word-overflow"]],
      );
      assert.throws(() => {
        return _render("actor-attribution-split", font, 150, input);
      }, /copy.choice/);
    }
  }
});
test("attribution source labels retain normalization and scoped data typography independently of body", () => {
  const source = getScopedVideoThemeSource({
    outer: getChartSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: {
                  graphic: {
                    body: { family: "courier" },
                    data: {
                      family: "inter",
                      weight: "700",
                      lineHeight: 2,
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
  const original = stockContracts["actor-attribution-split"].defaultInput;
  const input = {
    ...original,
    copy: { ...original.copy, choice: "Separate accounts" },
    collaborators: [
      { ...original.collaborators[0], label: "a\tCafe\u0301 01 ␍" },
      original.collaborators[1],
    ],
  };
  const slots = _slots(
    "actor-attribution-split",
    input,
    "figtreeStudio",
    source,
  );
  const report = getTextFitReportFromContent({
    item: "actor-attribution-split",
    revision: 0,
    slots,
  });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const layout = report.layouts["collaborators.0.label"];
  assert.ok(layout.profile === "generic");
  assert.equal(layout.slot.text, "a\tCafe\u0301 01 ␍");
  assert.equal(layout.layout.lines[0].run.text, "A CAFÉ 01 ␍");
  assert.equal(layout.style.font.fontId, "inter");
  assert.equal(layout.style.font.weight, 700);
  assert.equal(layout.style.figures, "tabular");
  const fallback = layout.layout.lines[0].run.graphemes.find((glyph) => {
    return glyph.text === "␍";
  })!;
  assert.equal(fallback.source.fontId, "controlSymbols");
  assert.equal(fallback.source.weight, 400);
  Object.values(report.layouts).forEach((value) => {
    return assertGeospatialSlotPaint(
      value,
      _render("actor-attribution-split", "figtreeStudio", 150, input, source),
    );
  });
});
test("attribution conditional guides never add text and moving groups keep the same intrinsic lines", () => {
  const input = {
    ...stockContracts["actor-attribution-split"].defaultInput,
    showActionGuides: false,
  };
  const report = getTextFitReportFromContent({
    item: "actor-attribution-split",
    revision: 0,
    slots: _slots("actor-attribution-split", input),
  });
  assert.equal(report.ok, true);
  for (const frame of [0, 13, 38, 62, 85, 97, 119, 150]) {
    const markup = _render(
      "actor-attribution-split",
      "figtreeStudio",
      frame,
      input,
    );
    assert.doesNotMatch(markup, /data-action-guide=/);
    for (const layout of Object.values(report.layouts)) {
      assertGeospatialSlotPaint(layout, markup);
    }
    assert.match(
      markup,
      /data-stamp-event="event-1" transform="translate\([^)]+\)"/,
    );
  }
  assert.match(
    _render("actor-attribution-split", "figtreeStudio", 150),
    /data-shared-stamp="true" transform="translate\(300 490\)"/,
  );
  assert.match(
    _render("actor-attribution-split", "figtreeStudio", 0),
    /data-shared-stamp="true" transform="translate\(300 245\)"/,
  );
});
test("missing generic glyphs produce contextual issues while Classic keeps authored copy", () => {
  const original = stockContracts["actor-attribution-split"].defaultInput;
  const input = {
    ...original,
    events: original.events.map((event, index) => {
      return index ? event : { ...event, label: "界" };
    }),
  };
  for (const font of ["arial", "figtreeStudio", "inter", "jetbrainsMono"]) {
    const report = getTextFitReportFromContent({
      item: "actor-attribution-split",
      revision: 0,
      slots: _slots("actor-attribution-split", input, font),
    });
    assert.equal(report.ok, font === "arial");
    if (font !== "arial") {
      assert.equal(report.issues[0].slotId, "events.0.label");
      assert.equal(report.issues[0].reason, "unsupported-sequence");
      assert.deepEqual(report.issues[0].fieldPath, ["events", 0, "label"]);
      assert.throws(() => {
        return _render("actor-attribution-split", font, 150, input);
      }, /events.0.label/);
    }
  }
});

test("checked general schemas preserve every original invalid fixture and omitted Classic defaults", async () => {
  const { invalidInputs: actorInvalid } =
    await import("../presets/ActorAttributionSplit/ActorAttributionSplit.fixtures");
  const { invalidInputs: argumentInvalid } =
    await import("../presets/ArgumentBridge/ArgumentBridge.fixtures");
  const { parseStockInput } =
    await import("../contracts/parseStockInput/parseStockInput");
  for (const preset of PRESETS) {
    const contract = stockContracts[preset];
    assert.deepEqual(
      parseStockInput({ preset, rawInput: undefined }),
      contract.defaultInput,
    );
    for (const input of preset === "actor-attribution-split"
      ? actorInvalid
      : argumentInvalid) {
      const original = contract.inputSchema.safeParse(input),
        structural = contract.textLayout.structuralSchema.safeParse(input);
      assert.ok(!original.success && !structural.success);
      assert.deepEqual(structural.error.issues, original.error.issues);
      assert.throws(() => {
        return _slots(preset, input);
      });
    }
  }
});
test("large legacy tracking edits retain Classic admission and fixed authored sizes", async () => {
  const { getGeospatialHugeSource } = await import("./geospatialSlotFixtures");
  for (const preset of PRESETS) {
    for (const font of ["arial", "figtreeStudio"]) {
      const source = getGeospatialHugeSource(font);
      const slots = _slots(
        preset,
        stockContracts[preset].defaultInput,
        font,
        source,
      );
      const report = getTextFitReportFromContent({
        item: preset,
        revision: 0,
        slots,
      });
      assert.equal(report.ok, font === "arial");
      assert.ok(
        slots.every((slot) => {
          return slot.fontSize <= 24;
        }),
      );
      if (font === "arial") {
        assert.doesNotThrow(() => {
          return _render(
            preset,
            font,
            150,
            stockContracts[preset].defaultInput,
            source,
          );
        });
      } else {
        assert.throws(() => {
          return _render(
            preset,
            font,
            150,
            stockContracts[preset].defaultInput,
            source,
          );
        }, new RegExp(preset));
      }
    }
  }
});
