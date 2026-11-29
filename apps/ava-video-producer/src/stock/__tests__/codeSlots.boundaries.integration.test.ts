import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { match } from "ts-pattern";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { parseStockInput } from "../contracts/parseStockInput/parseStockInput";
import { stockContracts } from "../registry/stockContracts";
import {
  CODE_PRESETS,
  getCodeSource,
  getCodeReport,
  renderCode,
} from "./codeSlots.fixtures";

function _input(preset: (typeof CODE_PRESETS)[number], text: string) {
  return match(preset)
    .with("code-focus", (matchedPreset) => {
      return {
        ...stockContracts[matchedPreset].defaultInput,
        lines: [[{ text, color: "$color.text" }]],
        highlight: [0],
      };
    })
    .with("terminal-type", (matchedPreset) => {
      return { ...stockContracts[matchedPreset].defaultInput, command: text };
    })
    .with("scan-lines", (matchedPreset) => {
      return { ...stockContracts[matchedPreset].defaultInput, fields: [text] };
    })
    .exhaustive();
}
(
  [
    ["code-focus", 54, "lines.0", "code"],
    ["terminal-type", 54, "command", "field"],
    ["scan-lines", 20, "fields.0", "field"],
  ] as const
).forEach(([preset, count, slotId, role]) => {
  test(`${preset} uses a real scoped face boundary without a hidden classic gate`, () => {
    const input = _input(preset, "Ŵ".repeat(count));
    const capability = stockContracts[preset].textLayout;
    assert.ok(capability);
    assert.equal(capability.structuralSchema.safeParse(input).success, true);
    assert.equal(
      stockContracts[preset].inputSchema.safeParse(input).success,
      false,
    );
    assert.equal(
      getCodeReport(preset, input, getCodeSource("jetbrainsMono")).ok,
      true,
    );
    assert.doesNotThrow(() => {
      return renderCode(preset, input, getCodeSource("jetbrainsMono"));
    });
    const report = getCodeReport(preset, input, getCodeSource("inter"));
    assert.equal(report.ok, false);
    assert.equal(report.issues[0].slotId, slotId);
    assert.equal(report.issues[0].reason, "word-overflow");
    assert.throws(() => {
      return renderCode(preset, input, getCodeSource("inter"));
    }, /word-overflow/);
  });
  test(`${preset} rejects partial, malformed, overlength and unsupported script with source identity`, () => {
    const capability = stockContracts[preset].textLayout;
    assert.ok(capability);
    [
      {},
      null,
      { ...stockContracts[preset].defaultInput, extra: true },
      _input(preset, "X".repeat(count + 1)),
      _input(preset, "bad\nline"),
      _input(preset, "bad\tline"),
    ].forEach((invalid) => {
      assert.equal(
        capability.structuralSchema.safeParse(invalid).success,
        false,
      );
      assert.throws(() => {
        return getCodeReport(preset, invalid);
      });
    });
    const report = getCodeReport(preset, _input(preset, "אב"));
    assert.equal(report.ok, false);
    assert.equal(report.issues[0].slotId, slotId);
    assert.equal(report.issues[0].reason, "unsupported-sequence");
    const source = getCodeSource();
    const theme = makeResolvedVideoThemeFromSource(source);
    assert.deepEqual(
      parseStockInput({ preset, theme }),
      stockContracts[preset].defaultInput,
    );
    assert.notEqual(
      parseStockInput({ preset, theme }),
      parseStockInput({ preset, theme }),
    );
  });
  test(`${preset} exposes the same scoped role failure before drawing`, () => {
    const source = getScopedVideoThemeSource({
      outer: getCodeSource(),
      inner: {
        patches: [
          {
            fontSizes: { oversize: "200px", "4xl": "200px", xl: "200px" },
            other: {
              video: {
                semantic: {
                  text: {
                    graphic: { [role]: { size: "$fontSizes.oversize" } },
                  },
                },
              },
            },
          },
        ],
      },
    });
    const report = getCodeReport(
      preset,
      stockContracts[preset].defaultInput,
      source,
    );
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return issue.slotId === slotId;
      }),
    );
    assert.throws(
      () => {
        return renderCode(preset, stockContracts[preset].defaultInput, source);
      },
      new RegExp(slotId.replaceAll(".", "\\.")),
    );
  });
  test(`${preset} preserves the explicit JetBrains 1.3 rejection`, () => {
    const report = getCodeReport(
      preset,
      stockContracts[preset].defaultInput,
      getCodeSource("jetbrainsMono", 1.3),
    );
    assert.equal(report.ok, false);
    assert.equal(report.issues[0].reason, "line-overlap");
  });
  test(`${preset} declares every fully painted label when its shape switch is disabled`, () => {
    const fixture = stockContracts[preset].fixtures.find(
      propEq("id", "changed"),
    );
    assert.ok(fixture);
    [0, 60, 179].forEach((frame) => {
      const report = getCodeReport(preset, fixture.input);
      assert.deepEqual(
        [
          ...renderCode(preset, fixture.input, getCodeSource(), frame).matchAll(
            /data-text-slot="([^"]+)"/g,
          ),
        ].map((spanMatch) => {
          return spanMatch[1];
        }),
        Object.keys(report.layouts),
      );
    });
  });
});
test("all nine frozen code-family width policies remain exact in classic", () => {
  const rows: Array<{
    preset: string;
    paths: string[];
    fontSize: number;
    width: number;
    mono: boolean;
  }> = JSON.parse(
    readFileSync(
      new URL(
        "../../../tests/fixtures/legacyTextBudgets.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const source = VideoThemeSnapshots.toSource({
    snapshot: undefined,
    overrideIds: [],
  });
  let checked = 0;
  for (const preset of CODE_PRESETS) {
    stockContracts[preset].fixtures.forEach((fixture) => {
      assert.equal(getCodeReport(preset, fixture.input, source).ok, true);
      assert.doesNotThrow(() => {
        return renderCode(preset, fixture.input, source);
      });
    });
    const report = getCodeReport(
      preset,
      stockContracts[preset].defaultInput,
      source,
    );
    for (const row of rows.filter((entry) => {
      return entry.preset === preset;
    })) {
      const matches = Object.values(report.layouts).filter(({ slot }) => {
        return (
          slot.policy === "single-line" &&
          slot.classicReference &&
          (row.paths.includes(
            slot.fieldPath
              .map((part) => {
                return typeof part === "number" ? "*" : part;
              })
              .join("."),
          ) ||
            (row.paths.includes("lines.*.*.text") &&
              /^lines\.\d+$/.test(slot.slotId)))
        );
      });
      assert.ok(matches.length, `${preset}/${row.paths}`);
      for (const { slot } of matches) {
        assert.equal(slot.policy, "single-line");
        if (slot.policy !== "single-line") {
          continue;
        }
        assert.deepEqual(slot.classicReference, {
          fontId: row.mono ? "courier" : "arial",
          fontSize: row.fontSize,
        });
        assert.equal(slot.width, row.width);
      }
      checked += 1;
    }
  }
  assert.equal(checked, 9);
});

test("code structural validation retains joined original UTF16 limits and highlight references", () => {
  const capability = stockContracts["code-focus"].textLayout;
  assert.ok(capability);
  const complete = {
    ...stockContracts["code-focus"].defaultInput,
    lines: [
      [
        { text: "x".repeat(27), color: "$color.text" },
        { text: "x".repeat(27), color: "$color.accent" },
      ],
    ],
    highlight: [0],
  };
  assert.equal(capability.structuralSchema.safeParse(complete).success, true);
  assert.equal(
    capability.structuralSchema.safeParse({
      ...complete,
      lines: [
        [
          complete.lines[0][0],
          { ...complete.lines[0][1], text: "x".repeat(28) },
        ],
      ],
    }).success,
    false,
  );
  assert.equal(
    capability.structuralSchema.safeParse({
      ...complete,
      lines: [[{ text: "e\u0301".repeat(28), color: "$color.text" }]],
    }).success,
    false,
  );
  assert.equal(
    capability.structuralSchema.safeParse({ ...complete, highlight: [1] })
      .success,
    false,
  );
});
