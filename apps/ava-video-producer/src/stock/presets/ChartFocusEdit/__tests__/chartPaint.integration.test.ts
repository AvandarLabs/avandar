/** Which colors and marks the chart paints, and what it leaves out. */
import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import { getUnion } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  ACCENT,
  BUILT_IN_THEMES,
  draw,
  getTheme,
  INPUTS,
  readFrame,
  themeNames,
  type InputName,
} from "./chartStage";
import type { Input } from "../ChartFocusEdit.schema";

const READABLE = 4.5;

BUILT_IN_THEMES.concat("light-ground", "bright-muted").forEach((themeName) => {
  test(`names and numbers stay readable under ${themeName}`, () => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "changed", "long-rows"] as const).forEach((inputName) => {
      [45, 73, 90, 106, 150].forEach((frame) => {
        const drawn = readFrame({
          frame,
          input: INPUTS[inputName],
          themeName,
        });
        const texts = drawn.texts.filter(({ label }) => {
          return (
            /^\d/.test(label) ||
            INPUTS[inputName].categories.some(propEq("label", label))
          );
        });
        assert.ok(texts.length >= 6);
        texts.forEach(({ label, attributes, top, lines }) => {
          // The name at the pointer is still fading in on its first frames.
          const isArriving = frame === 73 && lines[0].opacity < 1;
          const contrast = getPaintedContrast({
            fill: attributes.fill ?? "#000000",
            opacity: lines[0].opacity,
            ground,
          });
          assert.ok(
            isArriving || contrast >= READABLE,
            `${inputName} f${frame}: ${label} at ${top} has ${contrast}`,
          );
        });
      });
    });
  });
});

test("the accent belongs to bars alone, in every theme", () => {
  themeNames.forEach((themeName) => {
    (["default", "changed", "direct"] as const).forEach((inputName) => {
      [36, 73, 90, 150].forEach((frame) => {
        const markup = draw({ frame, input: INPUTS[inputName], themeName });
        const accents = markup.split(ACCENT).length - 1;
        assert.equal(accents, 3, `${themeName} ${inputName} f${frame}`);
      });
    });
  });
});

test("pointer and second heading have the color of text and no other", () => {
  BUILT_IN_THEMES.concat("light-ground").forEach((themeName) => {
    const markup = draw({ frame: 150, input: INPUTS.default, themeName });
    const getFills = (marker: string): string[] => {
      const group = markup.match(new RegExp(`<g ${marker}[^>]*>.*?</g>`, "s"))!;
      return [...group[0].matchAll(/ fill="([^"]*)"/g)].map(([, fill]) => {
        return fill;
      });
    };
    const { text } = getTheme(themeName).semantic.color;
    const fills = [...getFills("data-context"), ...getFills("data-state")];
    assert.ok(fills.length >= 3, themeName);
    assert.deepEqual([...new Set(fills)], [text], themeName);
  });
});

test("the pointer stands over the focused bar and gives its own name", () => {
  const names: Partial<Record<InputName, string>> = {
    default: "Ink",
    changed: "Labels",
    endpoints: "Zero",
  };
  themeNames.forEach((themeName) => {
    Object.entries(names).forEach(([inputName, label]) => {
      const input: Input = INPUTS[inputName as InputName];
      const drawn = readFrame({ frame: 150, input, themeName });
      const bar = drawn.bars.get(input.focusId!)!;
      const pointer = getUnion(
        drawn.ink.filter(({ data }) => {
          return "data-context" in data;
        }),
      );
      assert.ok(pointer, `${themeName}: no pointer`);
      const gap = bar.top - pointer.bottom;
      assert.ok(gap >= 1 && gap <= 8, `${themeName}: pointer ${gap} above`);
      assert.ok(pointer.left >= bar.left && pointer.left <= bar.left + 12);
      const named = drawn.texts.filter((text) => {
        return text.label === label && text.top < bar.top;
      });
      const over = named.filter(({ bottom }) => {
        return bottom > bar.top - 14 && bottom < bar.top;
      });
      assert.equal(over.length, 1, `${themeName}: no name over ${label}`);
    });
  });
});

test("a focused category without a name keeps a bare pointer", () => {
  const drawn = readFrame({ frame: 150, input: INPUTS["nameless-focus"] });
  assert.match(drawn.markup, /<g data-context="ink" opacity="1"><path/);
  assert.doesNotMatch(
    drawn.markup.match(/<g data-context[\s\S]*?<\/g>/)![0],
    /<text/,
  );
});

test("hidden values are on no frame", () => {
  Array.from({ length: 180 }, (_, frame) => {
    const markup = draw({ frame, input: INPUTS["hidden-values"] });
    assert.doesNotMatch(markup, /data-value-label|6200|9700/, `f${frame}`);
  });
});

test("the guide marks the old lane below the names, and only when asked", () => {
  themeNames.forEach((themeName) => {
    (["long-rows", "long-rows-focus", "changed"] as const).forEach(
      (inputName) => {
        const input: Input = INPUTS[inputName];
        const drawn = readFrame({ frame: 150, input, themeName });
        input.categories.forEach(({ id }) => {
          const guide = getUnion(
            drawn.ink.filter(({ data, opacity }) => {
              return data["data-before-guide"] === id && opacity >= 0.2;
            }),
          );
          assert.ok(guide, `${themeName} ${inputName}: no guide for ${id}`);
          assert.ok(guide.left < 24 && guide.right > 190);
        });
        assert.doesNotMatch(
          draw({
            frame: 150,
            input: { ...input, showBeforeGuide: false },
            themeName,
          }),
          /data-before-guide/,
        );
      },
    );
  });
});

test("minor grid lines step back and never come forward", () => {
  themeNames.forEach((themeName) => {
    const [first, last] = [36, 150].map((frame) => {
      const markup = draw({ frame, input: INPUTS.default, themeName });
      return Number(
        markup.match(/data-minor-grid="plot" opacity="([^"]*)"/)?.[1],
      );
    });
    assert.ok(last <= first, `${themeName}: ${first} to ${last}`);
  });
});

test("nothing keeps a value of Classic in another theme", () => {
  assertFollowsSentinelTheme({
    request: {
      preset: "chart-focus-edit",
      schemaVersion: 1,
      input: { ...INPUTS.default, showBeforeGuide: true },
    },
    frames: [36, 60, 73, 90, 150],
    marks: ["data-context", "data-before-guide", "data-value-label"],
  });
});
