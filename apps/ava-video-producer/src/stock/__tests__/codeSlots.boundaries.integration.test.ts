import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { parseStockInput } from "../contracts/parseStockInput/parseStockInput";
import { stockContracts } from "../registry/stockContracts";
import { getCodeSource, getCodeReport, renderCode } from "./codeSlots.fixtures";

function _input(text: string) {
  return { ...stockContracts[preset].defaultInput, fields: [text] };
}
const preset = "scan-lines";
const count = 20;
const slotId = "fields.0";
const role = "field";

test(`${preset} uses a real scoped face boundary without a hidden classic gate`, () => {
  const input = _input("Ŵ".repeat(count));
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
    _input("X".repeat(count + 1)),
    _input("bad\nline"),
    _input("bad\tline"),
  ].forEach((invalid) => {
    assert.equal(capability.structuralSchema.safeParse(invalid).success, false);
    assert.throws(() => {
      return getCodeReport(preset, invalid);
    });
  });
  const report = getCodeReport(preset, _input("אב"));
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
  const fixture = stockContracts[preset].fixtures.find(propEq("id", "changed"));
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

test("the frozen Scan Lines width policy remains exact in Classic", () => {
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
  stockContracts[preset].fixtures.forEach((fixture) => {
    assert.equal(getCodeReport(preset, fixture.input, source).ok, true);
    assert.doesNotThrow(() => {
      return renderCode(preset, fixture.input, source);
    });
  });
  const row = rows.find(propEq("preset", preset));
  assert.ok(row);
  const report = getCodeReport(
    preset,
    stockContracts[preset].defaultInput,
    source,
  );
  const matches = Object.values(report.layouts).filter(({ slot }) => {
    return (
      slot.policy === "single-line" &&
      slot.classicReference &&
      row.paths.includes(
        slot.fieldPath
          .map((part) => {
            return typeof part === "number" ? "*" : part;
          })
          .join("."),
      )
    );
  });
  assert.ok(matches.length, `${preset}/${row.paths}`);
  matches.forEach(({ slot }) => {
    assert.equal(slot.policy, "single-line");
    if (slot.policy === "single-line") {
      assert.deepEqual(slot.classicReference, {
        fontId: row.mono ? "courier" : "arial",
        fontSize: row.fontSize,
      });
      assert.equal(slot.width, row.width);
    }
  });
});

test("code structural validation retains joined original UTF16 limits and highlight references", () => {
  const schema = stockContracts["code-focus"].inputSchema;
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
  assert.equal(schema.safeParse(complete).success, true);
  assert.equal(
    schema.safeParse({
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
    schema.safeParse({
      ...complete,
      lines: [[{ text: "e\u0301".repeat(28), color: "$color.text" }]],
    }).success,
    false,
  );
  assert.equal(
    schema.safeParse({ ...complete, highlight: [1] }).success,
    false,
  );
});
