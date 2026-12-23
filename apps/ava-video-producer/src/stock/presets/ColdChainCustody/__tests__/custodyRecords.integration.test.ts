/** What is counted, named and hidden, and whether every input stays whole. */
import assert from "node:assert/strict";
import test from "node:test";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import {
  getUnion,
  isInside,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  BUILT_IN_THEMES,
  draw,
  INPUTS,
  isDrawable,
  readFrame,
  type CustodyFrame,
  type CustodyText,
  type InputName,
} from "./custodyStage";
import type { Input } from "../ColdChainCustody.schema";

const HOLD = 150;

/** The printed counts by column and row of the legend. */
function _getTallies(markup: string): Record<string, number> {
  return Object.fromEntries(
    [...markup.matchAll(/data-fact-total="([^"]*)"[^>]*>(\d+)<\/text>/g)].map(
      ([, key, count]) => {
        return [key, Number(count)];
      },
    ),
  );
}

function _getText({
  drawn,
  label,
}: Readonly<{ drawn: CustodyFrame; label: string }>): CustodyText {
  const [text, ...others] = drawn.texts.filter((candidate) => {
    return candidate.label === label;
  });
  assert.ok(text && others.length === 0, `${label} is drawn once`);
  return text;
}

/** The count printed on the same line as some words, right before them. */
function _getCountBeside({
  drawn,
  label,
}: Readonly<{ drawn: CustodyFrame; label: string }>): string | undefined {
  const words = _getText({ drawn, label });
  return drawn.texts.find(({ label: count, left, right, baselineY }) => {
    return (
      /^\d$/.test(count) &&
      baselineY === words.baselineY &&
      right <= words.left &&
      words.left - left <= 32
    );
  })?.label;
}

test("tallies count the last stop only", () => {
  const { default: input, changed } = INPUTS;
  assert.deepEqual(_getTallies(draw({ frame: HOLD, input })), {
    "0-0": 1,
    "0-1": 1,
    "0-2": 1,
    "1-0": 2,
    "1-1": 1,
    "2-0": 2,
    "2-1": 0,
    "2-2": 1,
  });
  assert.deepEqual(_getTallies(draw({ frame: HOLD, input: changed })), {
    "0-0": 1,
    "0-1": 1,
    "0-2": 1,
    "1-0": 1,
    "1-1": 2,
    // The seal of B is broken in transport only.
    "2-0": 1,
    "2-1": 0,
    "2-2": 2,
  });
});

test("the number of arrived containers stands beside the arrival line", () => {
  (["default", "changed", "one"] as const).forEach((inputName) => {
    const input = INPUTS[inputName];
    const drawn = readFrame({ frame: HOLD, input });
    const count = `${input.crates.length}`;
    const { arrival, total } = input.copy;
    assert.equal(_getCountBeside({ drawn, label: arrival }), count, inputName);
    assert.equal(_getCountBeside({ drawn, label: total }), count, inputName);
    // Under the last stop, away from the total of all containers.
    const [arrived, all] = [arrival, total].map((label) => {
      return _getText({ drawn, label });
    });
    assert.ok(arrived.left > 625 && all.right < 330);
  });
});

test("one bracket ties the tallies to the last stop", () => {
  (["default", "one", "five"] as const).forEach((inputName) => {
    const input = INPUTS[inputName];
    const drawn = readFrame({ frame: HOLD, input });
    const bracket = drawn.ink.filter(({ data }) => {
      return "data-last-stop-bracket" in data;
    });
    const stem = bracket.filter(({ left, right }) => {
      return left < 740 && right > 740 && right - left < 8;
    });
    const lastRow = getUnion(
      drawn.ink.filter(({ data }) => {
        return data["data-row-band"] === input.crates.at(-1)!.id;
      }),
    )!;
    assert.equal(stem.length, 1, `${inputName}: no stem at the last stop`);
    assert.ok(stem[0].top - lastRow.bottom <= 6, `${stem[0].top}`);
    const span = getUnion(bracket)!;
    ["logged", "acknowledged", "sealUnknown", "arrival"].forEach((key) => {
      const label = input.copy[key as keyof Input["copy"]];
      drawn.texts
        .filter((text) => {
          return text.label === label && text.top > lastRow.bottom;
        })
        .forEach(({ left, right, top }) => {
          assert.ok(left >= span.left && right <= span.right, key);
          assert.ok(top >= span.top, key);
        });
    });
    const { markup } = readFrame({
      frame: HOLD,
      input: { ...input, showLedger: false },
    });
    assert.doesNotMatch(markup, /data-last-stop-bracket/);
  });
});

test("without the ledger there is no number, and the words stay", () => {
  const input = { ...INPUTS.changed, showLedger: false };
  const drawn = readFrame({ frame: HOLD, input });
  const labels = drawn.texts.map(({ label }) => {
    return label;
  });
  assert.deepEqual(
    labels.filter((label) => {
      return /\d/.test(label);
    }),
    [],
  );
  const { total: _total, ...words } = input.copy;
  Object.values(words).forEach((word) => {
    assert.ok(labels.includes(word), word);
  });
  assert.match(drawn.markup, /data-physical-receipt="3"/);
});

/** Ink that is there whether or not the monitoring record is shown. */
function _getOtherInk(ink: readonly Ink[]): Ink[] {
  return ink.filter(({ data }) => {
    return !(
      "data-monitoring" in data ||
      "data-last-stop-bracket" in data ||
      data["data-legend-column"] === "0"
    );
  });
}

test("hiding the monitoring record moves nothing else", () => {
  [36, 80, 118, HOLD].forEach((frame) => {
    const [shown, hidden] = [true, false].map((showMonitoring) => {
      return readFrame({
        frame,
        input: { ...INPUTS.changed, showMonitoring },
      });
    });
    assert.ok(shown.ink.length > _getOtherInk(shown.ink).length);
    assert.deepEqual(
      _getOtherInk(hidden.ink).map(_getBox),
      _getOtherInk(shown.ink).map(_getBox),
    );
    const words = Object.entries(INPUTS.changed.copy).filter(([key]) => {
      return !["logged", "review", "missing"].includes(key);
    });
    words.forEach(([, label]) => {
      const places = [shown, hidden].map(({ texts }) => {
        return texts.find((text) => {
          return text.label === label;
        })?.left;
      });
      assert.equal(places[0], places[1], label);
    });
  });
});

function _getBox({ left, top, right, bottom }: Ink): number[] {
  return [left, top, right, bottom];
}

test("each toggle hides its own layer and nothing else", () => {
  const input = INPUTS.changed;
  const layers = {
    showMonitoring: /data-monitoring=/,
    showLedger: /data-fact-total=/,
    showIdentityRibbon: /aria-label="a"/,
    geographyMode: /data-globe=/,
  };
  const off = {
    showMonitoring: false,
    showLedger: false,
    showIdentityRibbon: false,
    geographyMode: "schematic-only",
  } as const;
  const names = Object.keys(layers) as Array<keyof typeof layers>;
  names.forEach((name) => {
    const markup = draw({
      frame: HOLD,
      input: { ...input, [name]: off[name] },
    });
    names.forEach((other) => {
      const isShown = layers[other].test(markup);
      assert.equal(isShown, other !== name, `${name} off: ${other}`);
    });
  });
  const none = draw({ frame: HOLD, input: { ...input, ...off } });
  names.forEach((name) => {
    assert.doesNotMatch(none, layers[name]);
  });
  assert.match(none, /data-ack="false"/);
  assert.match(none, /data-seal-mark="unknown"/);
  assert.match(none, /data-physical-receipt="3"/);
});

test("only what is shown and unresolved is emphasized", () => {
  const getRuns = (input: Input): string[] => {
    const { ink } = readFrame({ frame: 127, input });
    return [
      ...new Set(
        ink.flatMap(({ data }) => {
          return "data-exceptions" in data
            ? [
                `${data["data-container"]} ${data["data-stop"]} ${data["data-exceptions"]}`,
              ]
            : [];
        }),
      ),
    ].sort();
  };
  const all = "monitoring,acknowledgement,seal";
  assert.deepEqual(getRuns(INPUTS.default), [
    "b clinic monitoring",
    "b vehicle monitoring",
    `c clinic ${all}`,
    `c vehicle ${all}`,
  ]);
  assert.deepEqual(getRuns(INPUTS.changed), [
    "a clinic acknowledgement,seal",
    "b clinic monitoring",
    // Its acknowledgement was recorded, so two outlines leave it out.
    "b vehicle monitoring",
    "b vehicle seal",
    `c clinic ${all}`,
    `c vehicle ${all}`,
  ]);
  assert.deepEqual(getRuns({ ...INPUTS.default, showMonitoring: false }), [
    "c clinic acknowledgement,seal",
    "c vehicle acknowledgement,seal",
  ]);
});

test("the emphasis encloses the facts it names", () => {
  const input = INPUTS.changed;
  const drawn = readFrame({ frame: 127, input });
  const outline = getUnion(
    drawn.ink.filter(({ data }) => {
      return data["data-container"] === "c" && "data-exceptions" in data;
    }),
  )!;
  const marks = drawn.facts.filter(({ crateId, stopId }) => {
    return crateId === "c" && stopId !== "depot";
  });
  marks.forEach(({ ink }) => {
    ink.forEach((piece) => {
      assert.ok(isInside(piece, outline));
    });
  });
});

test("stops that carry are drawn unlike the ones that stand", () => {
  const getGlyph = (kind: Input["stops"][number]["kind"]): string => {
    const input: Input = {
      ...INPUTS.default,
      stops: INPUTS.default.stops.map((stop) => {
        return { ...stop, kind };
      }),
    };
    const { ink } = readFrame({ frame: 40, input });
    const glyph = ink.filter(({ data }) => {
      return data["data-stop-glyph"] === "vehicle";
    });
    assert.ok(glyph.length > 0, kind);
    return JSON.stringify(glyph.map(_getBox));
  };
  const [vehicle, courier] = (["vehicle", "courier"] as const).map(getGlyph);
  const facilities = (
    ["depot", "clinic", "collector", "laboratory"] as const
  ).map(getGlyph);
  assert.equal(new Set(facilities).size, 1);
  assert.equal(new Set([vehicle, courier, facilities[0]]).size, 3);
  // The screen both of them used to share with a computer.
  [vehicle, courier].forEach((glyph) => {
    assert.ok(!glyph.includes("M-22 -17 H22 V12"));
  });
});

test("nothing on any frame keeps a value of Classic under another theme", () => {
  assertFollowsSentinelTheme({
    request: {
      preset: "cold-chain-custody",
      schemaVersion: 1,
      input: {
        ...INPUTS.changed,
        stops: INPUTS["other-stops"].stops,
      },
    },
    frames: [40, 66, 90, 120, 128, 150],
    marks: ["data-exceptions", "data-last-stop-bracket", "data-row-band"],
  });
});

BUILT_IN_THEMES.forEach((themeName) => {
  test(`every accepted input is drawn whole: ${themeName}`, () => {
    (Object.keys(INPUTS) as InputName[])
      .filter((inputName) => {
        return isDrawable({ themeName, inputName });
      })
      .forEach((inputName) => {
        const input = INPUTS[inputName];
        const { texts } = readFrame({ frame: HOLD, input, themeName });
        const labels = texts.map(({ label }) => {
          return label;
        });
        [
          input.sceneLabel,
          ...Object.values(input.copy),
          ...input.stops.map(({ label }) => {
            return label;
          }),
          ...input.crates.flatMap(({ id, label }) => {
            return [id, label];
          }),
        ]
          .filter(Boolean)
          .forEach((label) => {
            assert.ok(labels.includes(label), `${inputName}: ${label}`);
          });
      });
  });
});
