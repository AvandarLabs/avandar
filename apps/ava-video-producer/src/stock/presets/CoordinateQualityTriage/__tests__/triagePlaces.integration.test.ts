import assert from "node:assert/strict";
import test from "node:test";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  isInside,
  isOverlapping,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  getMarks,
  getRoundGap,
  getScene,
  isNumberOfKey,
  listTouchingKeys,
} from "./triageScene";
import { TRIAGE_INPUTS, TRIAGE_NAMES, triageStage } from "./triageStage";

const { draw, getTheme, paintThemes } = triageStage;
const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };
/** Where the map lies, with a point on its edge. */
const MAP = { left: 44, top: 174, right: 396, bottom: 396 };

TRIAGE_NAMES.forEach((name) => {
  test(`no words run into words, lines, keys or the edge in any theme: ${name}`, () => {
    const input = TRIAGE_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [45, 150].forEach((frame) => {
        const shot = { frame, input, themeName };
        const where = `${name} ${themeName} f${frame}`;
        const { markup, words, keys, sources } = getScene(shot);
        const all = [...keys, ...sources];
        const free = words.filter((word) => {
          return !isNumberOfKey({ word, keys: all });
        });
        assert.equal(words.length - free.length, all.length, `${where} keys`);
        // A number stands inside the ring of its own key.
        const clashes = listWordClashes({ markup }).filter((clash) => {
          return free.some(({ label, left, top }) => {
            const place = `${left.toFixed(1)} ${top.toFixed(1)}`;
            return clash.startsWith(`"${label}" ${place}`);
          });
        });
        assert.deepEqual(clashes, [], where);
        free.forEach((word) => {
          const struck = all.filter(({ box }) => {
            return isOverlapping(word, box);
          });
          assert.deepEqual(struck, [], `${where} ${word.label}`);
        });
        assert.deepEqual(listTouchingKeys([all, all]), [], where);
        all.forEach(({ row, box }) => {
          assert.ok(isInside(box, STAGE), `${where} ${row}`);
        });
      });
    });
  });
});

test("a leader touches only the point and the row it joins", () => {
  TRIAGE_NAMES.forEach((name) => {
    const input = TRIAGE_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [120, 165].forEach((frame) => {
        const { ink, words, keys, sources } = getScene({
          frame,
          input,
          themeName,
        });
        const where = `${name} ${themeName} f${frame}`;
        const points = getMarks({ ink, name: "data-point" });
        const lines = ink.filter(({ data }) => {
          return data["data-leader"] !== undefined;
        });
        lines.forEach((line) => {
          const row = line.data["data-leader"];
          const { latitude, longitude } = input.rows.find(({ id }) => {
            return id === row;
          })!;
          const isOfOtherPlace = (id: string): boolean => {
            const other = input.rows.find((candidate) => {
              return candidate.id === id;
            })!;
            return other.latitude !== latitude || other.longitude !== longitude;
          };
          const struck = [
            ...words.map(({ label, ...box }) => {
              return { row: label, box };
            }),
            ...keys,
            ...[...sources, ...points].filter(({ row: id }) => {
              return isOfOtherPlace(id);
            }),
          ].filter(({ box }) => {
            return isOverlapping(line, box);
          });
          assert.deepEqual(struck, [], `${where} ${row}`);
        });
      });
    });
  });
});

test("leaders of different places never meet", () => {
  TRIAGE_NAMES.forEach((name) => {
    const input = TRIAGE_INPUTS[name];
    const { ink } = getScene({ frame: 150, input });
    const lines = ink.filter(({ data }) => {
      return data["data-leader"] !== undefined;
    });
    const getPlace = ({ data }: Ink): string => {
      const { latitude, longitude } = input.rows.find(({ id }) => {
        return id === data["data-leader"];
      })!;
      return `${latitude} ${longitude}`;
    };
    lines.forEach((one) => {
      lines.forEach((other) => {
        assert.ok(
          getPlace(one) === getPlace(other) || !isOverlapping(one, other),
          `${name} ${getPlace(one)} meets ${getPlace(other)}`,
        );
      });
    });
  });
});

test("one place, a corner too, always has its leader", () => {
  (["default", "samePlace", "samePlaceHidden", "changed"] as const).forEach(
    (name) => {
      const input = TRIAGE_INPUTS[name];
      const { ink } = getScene({ frame: 150, input });
      const plotted = getMarks({ ink, name: "data-point" });
      const leaders = getMarks({ ink, name: "data-leader" });
      assert.deepEqual(
        leaders.map(({ row }) => {
          return row;
        }),
        plotted.map(({ row }) => {
          return row;
        }),
        name,
      );
      assert.ok(leaders.length > 0, name);
    },
  );
});

test("a key on the map stands closest to its own point, off every point", () => {
  TRIAGE_NAMES.forEach((name) => {
    const input = TRIAGE_INPUTS[name];
    ["classic", "wildest-lines", "thickest-lines"].forEach((themeName) => {
      const { ink, keys } = getScene({ frame: 150, input, themeName });
      const points = getMarks({ ink, name: "data-point" });
      const onMap = keys.filter(({ box }) => {
        return box.bottom < MAP.bottom;
      });
      assert.equal(onMap.length, points.length, name);
      onMap.forEach(({ row, box }) => {
        const where = `${name} ${themeName} ${row}`;
        assert.ok(isInside(box, MAP), where);
        points.forEach((point) => {
          assert.ok(getRoundGap([box, point.box]) > 0, `${where} ${point.row}`);
        });
      });
    });
  });
});

test("every word and number is readable on its own ground in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [45, 64, 120, 165].forEach((frame) => {
      (["default", "samePlace"] as const).forEach((name) => {
        const markup = draw({ frame, input: TRIAGE_INPUTS[name], themeName });
        const { keys, sources } = getScene({
          frame,
          input: TRIAGE_INPUTS[name],
          themeName,
        });
        const where = `${name} ${themeName} f${frame}`;
        const isOnKey = ({ left, top }: { left: number; top: number }) => {
          return [...keys, ...sources].some(({ box }) => {
            return isInside({ left, top, right: left, bottom: top }, box);
          });
        };
        const outside = listFaintWords({ markup, ground }).filter((word) => {
          return !isOnKey(word);
        });
        assert.deepEqual(outside, [], where);
        // Round keys are no cards to the helper, so it gets their fill.
        const [, fill] = /<circle[^>]*r="9"[^>]*fill="([^"]*)"/.exec(markup)!;
        const inside = listFaintWords({
          markup: markup.replace(/<rect[^>]*>(<\/rect>)?/g, ""),
          ground: fill,
        }).filter(isOnKey);
        assert.deepEqual(inside, [], where);
      });
    });
  });
});

test("what waits or is done never outshines a lit value or a landed key", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const { ink } = getScene({
      frame: 150,
      input: TRIAGE_INPUTS.default,
      themeName,
    });
    const [{ color: keyFill }] = ink.filter(({ data }) => {
      return data["data-source-key"] !== undefined;
    });
    const getStrongest = ({
      name,
      row,
    }: Readonly<{ name: string; row?: string }>): number => {
      return Math.max(
        ...ink
          .filter(({ data, color }) => {
            // All keys are filled alike, so their rings tell them apart.
            const isOwn =
              row === undefined ? data[name] !== undefined : data[name] === row;
            return isOwn && color !== keyFill;
          })
          .map(({ color, opacity }) => {
            return getPaintedContrast({ fill: color, opacity, ground });
          }),
      );
    };
    const quiet = Math.max(
      ...["data-source-key", "data-map-grid", "data-tray-body"].map((name) => {
        return getStrongest({ name });
      }),
    );
    const plotted = getStrongest({ name: "data-moving-row-key", row: "a" });
    const rejected = getStrongest({ name: "data-moving-row-key", row: "b" });
    const lit = getStrongest({ name: "data-lit-value" });
    [plotted, rejected, lit].forEach((strong) => {
      assert.ok(
        quiet <= Math.max(strong, 1.5) + 0.01,
        `${themeName} ${quiet} ${strong}`,
      );
    });
  });
});

test("Classic keeps the type sizes of the graphic", () => {
  const markup = draw({ frame: 120, input: TRIAGE_INPUTS.default });
  const getSize = (label: string): number => {
    const [, size] = new RegExp(
      `<text[^>]*aria-label="${label}"[^>]*font-size="([\\d.]+)"`,
    ).exec(markup)!;
    return Number(size);
  };
  assert.equal(getSize("Fictional schematic geography"), 16);
  assert.equal(getSize("Derived display"), 14);
  assert.equal(getSize("Plotted"), 14);
  assert.equal(getSize("Missing coordinate"), 12);
  assert.equal(getSize("120"), 12);
  const tallies = [
    ...markup.matchAll(/data-outcome-count="\d"[^>]*font-size="(\d+)"/g),
  ];
  assert.deepEqual(
    tallies.map(([, size]) => {
      return size;
    }),
    ["20", "20", "20", "20"],
  );
});
