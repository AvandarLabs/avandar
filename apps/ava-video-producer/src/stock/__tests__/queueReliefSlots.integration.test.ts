import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getQueueItemLayoutFromInputAndFrame } from "../presets/QueueRelief/getQueueItemLayoutFromInputAndFrame";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralFitTextFixtures as fixtures } from "./GeneralFitTextFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";

const preset = "queue-relief";
test("queue inventory includes closed bays and only enabled item labels", () => {
  const input = stockContracts[preset].defaultInput;
  const slots = fixtures.slots(preset, input);
  assert.deepEqual(
    slots.map((slot) => {
      return slot.slotId;
    }),
    [
      "capacityChangeLabel",
      "queueLabel",
      "completionLabel",
      ...input.serviceSlots.map((_, index) => {
        return `serviceSlots.${index}.label`;
      }),
      ...input.items.map((_, index) => {
        return `items.${index}.label`;
      }),
    ],
  );
  const hidden = fixtures.slots(preset, { ...input, showItemLabels: false });
  assert.equal(hidden.length, 3 + input.serviceSlots.length);
});

test("queue fixtures preserve the fixed bay-label reservation during expansion", () => {
  for (const fixture of stockContracts[preset].fixtures) {
    assert.equal(
      fixtures.report(preset, fixture.input, getChartSource("arial")).ok,
      true,
    );
    for (const font of ["figtreeStudio", "inter", "jetbrainsMono"]) {
      const report = fixtures.report(
        preset,
        fixture.input,
        getChartSource(font),
      );
      assert.equal(
        report.ok,
        true,
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
    }
  }
});
test("queue checked paint keeps source indices and intrinsic lines through traveling poses", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    serviceSlots: stockContracts[preset].defaultInput.serviceSlots.map(
      (bay) => {
        return { ...bay, label: "A" };
      },
    ),
  };
  for (const font of ["figtreeStudio", "inter", "jetbrainsMono"]) {
    const source = getChartSource(font);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    const theme = makeResolvedVideoThemeFromSource(source);
    const motion = makeVideoMotionFromTokens(theme.semantic.motion);
    for (const frame of [0, 25, 62, 85, 114, 150]) {
      const markup = fixtures.render(preset, input, source, frame);
      Object.values(report.layouts).forEach((layout) => {
        const index = layout.slot.fieldPath[1];
        if (layout.slot.fieldPath[0] !== "items" || typeof index !== "number") {
          assertGeospatialSlotPaint(layout, markup);
          return;
        }
        const pose = getQueueItemLayoutFromInputAndFrame({
          input,
          index,
          frame,
          motion,
        });
        assertGeospatialSlotPaint(layout, markup, {
          x: pose.x + 20,
          y: pose.y + 18,
        });
      });
    }
  }
});
test("queue full-bay labels have a real-font boundary before the service token", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    serviceSlots: stockContracts[preset].defaultInput.serviceSlots.map(
      (bay) => {
        return { ...bay, label: "W".repeat(18) };
      },
    ),
  };
  const source = (font: string) => {
    return getScopedVideoThemeSource({
      outer: getChartSource(font, 1.6),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: {
                  text: { graphic: { data: { letterSpacing: 0.2 } } },
                },
              },
            },
          },
        ],
      },
    });
  };
  assert.equal(
    fixtures.report(preset, input, source("jetbrainsMono")).ok,
    true,
  );
  const report = fixtures.report(preset, input, source("figtreeStudio"));
  assert.deepEqual(
    report.issues.map((issue) => {
      return [issue.slotId, issue.reason];
    }),
    [
      ["serviceSlots.0.label", "height-overflow"],
      ["serviceSlots.1.label", "height-overflow"],
    ],
  );
  assert.throws(() => {
    return fixtures.render(preset, input, source("figtreeStudio"));
  }, /queue-relief.*serviceSlots\.0\.label/);
});
test("queue rejects incomplete and overlength source before producing geometry", () => {
  for (const input of [
    {},
    { ...stockContracts[preset].defaultInput, items: [] },
    { ...stockContracts[preset].defaultInput, queueLabel: "Q".repeat(25) },
  ]) {
    assert.throws(() => {
      return fixtures.slots(preset, input);
    });
  }
});

test("queue-relief checked paint selects all twelve real instances through its data role", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    capacityChangeLabel: "a\tCafe\u0301 01 ␍",
  };
  for (const font of ["figtreeStudio", "inter", "jetbrainsMono"]) {
    for (const weight of ["400", "500", "600", "700"]) {
      const source = fixtures.source(font, weight);
      const report = fixtures.report(preset, input, source);
      assert.equal(report.ok, true, JSON.stringify(report.issues));
      const markup = fixtures.render(preset, input, source);
      Object.values(report.layouts).forEach((layout) => {
        const index = layout.slot.fieldPath[1];
        const pose =
          layout.slot.fieldPath[0] === "items" && typeof index === "number"
            ? { x: 700, y: 184 + index * 48 }
            : undefined;
        assertGeospatialSlotPaint(layout, markup, pose);
      });
      const heading = report.layouts.capacityChangeLabel;
      assert.ok(heading.profile === "generic");
      assert.equal(heading.style.font.fontId, font);
      assert.equal(heading.style.font.weight, Number(weight));
      assert.equal(heading.layout.lines[0].text, "A CAFÉ 01 ␍");
      const glyphs = heading.layout.lines.flatMap((line) => {
        return line.run.graphemes;
      });
      const accent = glyphs.find((glyph) => {
        return glyph.text === "É";
      });
      const control = glyphs.find((glyph) => {
        return glyph.text === "␍";
      });
      assert.deepEqual([accent?.start, accent?.end], [5, 7]);
      assert.equal(control?.source.fontId, "controlSymbols");
      assert.equal(control?.source.weight, 400);
      assert.equal(heading.style.figures, "tabular");
    }
  }
});
test("queue-relief retains large Classic tracking edits while generic reports actual geometry", () => {
  const input = stockContracts[preset].defaultInput;
  assert.equal(
    fixtures.report(preset, input, fixtures.source("arial", "700", 5)).ok,
    true,
  );
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, fixtures.source("arial", "700", 5));
  });
  assert.throws(() => {
    return fixtures.render(preset, input, fixtures.source("inter", "700", 5));
  }, new RegExp(preset));
  const generic = fixtures.report(
    preset,
    input,
    fixtures.source("inter", "700", 5),
  );
  assert.equal(generic.ok, false);
  assert.ok(
    generic.issues.some((issue) => {
      return ["line-overflow", "height-overflow", "word-overflow"].includes(
        issue.reason,
      );
    }),
  );
});
