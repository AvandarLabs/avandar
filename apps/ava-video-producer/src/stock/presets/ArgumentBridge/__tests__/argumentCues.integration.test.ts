/** Nothing before its cue, one of each label, and the theme's own sizes. */
import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  draw,
  getInputNames,
  getWord,
  getWords,
  INPUTS,
  readFrame,
  themeNames,
  type ArgumentFrame,
} from "./argumentStage";

/** Stretches in which the picture stands still, up to the next cue. */
const REST = [
  { from: 36, to: 45.75 },
  { from: 84, to: 84.75 },
  { from: 98, to: 98.75 },
  { from: 110, to: 110.75 },
  { from: 130, to: 149 },
];

themeNames.forEach((themeName) => {
  test(`nothing changes before the next cue under ${themeName}`, () => {
    const input = INPUTS.requires;
    REST.forEach(({ from, to }) => {
      const resting = draw({ frame: from, input, themeName });
      getQuarterFrames({ from, to }).forEach((frame) => {
        assert.equal(draw({ frame, input, themeName }), resting, `f${frame}`);
      });
    });
  });
});

/** How much of the stub is painted above the rail, without its gaps. */
function _getStubPaint({ ink, rail, markup }: Readonly<ArgumentFrame>): number {
  const tops = ink
    .filter(({ data, opacity }) => {
      return data["data-argument-stub"] === "connector" && opacity > 0.3;
    })
    .map(({ top }) => {
      return top;
    });
  if (!rail || tops.length === 0) {
    return 0;
  }
  const stub = markup.split('data-argument-stub="connector"')[1];
  const [drawn] = stub.split("</g></g>");
  const get = (name: string): string | undefined => {
    return drawn.match(new RegExp(`stroke-${name}="([^"]*)"`))?.[1];
  };
  const [dash, gap] = (get("dasharray") ?? "1 0").split(" ").map(Number);
  const offset = Number(get("dashoffset") ?? 0);
  const period = dash + gap;
  // The stub starts in the middle of the rail, which covers its lower end.
  const covered = (rail.bottom - rail.top) / 2;
  const step = 0.1;
  const steps = Math.round((rail.top - Math.min(...tops)) / step);
  const painted = Array.from({ length: Math.max(0, steps) }, (_, index) => {
    const place = covered + (index + 0.5) * step + offset;
    return ((place % period) + period) % period;
  }).filter((place) => {
    return place <= dash;
  });
  return step * painted.length;
}

themeNames.forEach((themeName) => {
  test(`the stub is seen over the rail from f85 on under ${themeName}`, () => {
    (["default", "requires", "changed"] as const).forEach((name) => {
      const input = INPUTS[name];
      const getPaint = (frame: number): number => {
        return _getStubPaint(readFrame({ frame, input, themeName }));
      };
      assert.equal(getPaint(84.75), 0, name);
      const first = getPaint(85);
      assert.ok(first >= 3, `${name}: ${first}`);
      const paints = getQuarterFrames({ from: 85, to: 98 }).map(getPaint);
      paints.slice(1).forEach((paint, index) => {
        assert.ok(paint >= paints[index], name);
      });
      assert.ok(paints.at(-1)! > first + 3, name);
    });
  });
});

themeNames.forEach((themeName) => {
  test(`every post is seen over its card from f46 on under ${themeName}`, () => {
    const input = INPUTS.requires;
    assert.deepEqual(readFrame({ frame: 45.75, input, themeName }).posts, []);
    const { posts, cards } = readFrame({ frame: 46, input, themeName });
    assert.equal(posts.length, 3);
    posts.forEach((post, index) => {
      assert.ok(cards[index].top - post.top >= 3, `${post.top}`);
    });
  });
});

["classic", "figtree-studio", "slowest-everything", "tempo-0-together"].forEach(
  (themeName) => {
    test(`no label is ever painted twice under ${themeName}`, () => {
      getQuarterFrames({ from: 12, to: 150 }).forEach((frame) => {
        const labels = getWords(
          readFrame({ frame, input: INPUTS.requires, themeName }),
        ).map(({ label }) => {
          return label;
        });
        assert.equal(new Set(labels).size, labels.length, `f${frame}`);
      });
    });
  },
);

/** The type size a label is painted in. */
function _getSize({
  themeName,
  label,
}: Readonly<{ themeName: string; label: string }>): number {
  return readFrame({
    frame: 149,
    input: INPUTS.requires,
    themeName,
  }).texts.find(propEq("label", label))!.fontSize;
}

test("each label follows its step of the type scale as far as it fits", () => {
  const { conclusion, connectorText, premiseHeading } = INPUTS.requires;
  [
    { step: "6xl", label: conclusion, size: 24 },
    { step: "xl", label: connectorText, size: 18 },
    { step: "xl", label: premiseHeading, size: 18 },
  ].forEach(({ step, label, size }) => {
    assert.equal(_getSize({ themeName: "classic", label }), size, label);
    const largest = _getSize({ themeName: `font-step-${step}-at-96`, label });
    assert.ok(largest > size, `${label}: ${largest}`);
    // No fitted type is larger than 32, whatever the step says.
    [36, 40].forEach((step96) => {
      const themeName = `font-step-${step}-at-${step96}`;
      assert.equal(_getSize({ themeName, label }), largest, label);
    });
  });
});

test("card borders follow the theme's lines and keep the cards in place", () => {
  const getBorder = (markup: string): number => {
    const card = markup.split("data-premise-card=")[1];
    return Number(card.match(/<rect[^>]*stroke-width="([^"]*)"/)?.[1] ?? 1);
  };
  const read = (themeName: string) => {
    return readFrame({ frame: 149, input: INPUTS.requires, themeName });
  };
  const [plain, heavy] = [read("classic"), read("heavy-lines")];
  assert.equal(getBorder(plain.markup), 1);
  assert.ok(getBorder(heavy.markup) > 2);
  assert.deepEqual(heavy.cards, plain.cards);
  getInputNames("thickest-lines").forEach((name) => {
    const input = INPUTS[name];
    const themeName = "thickest-lines";
    const held = readFrame({ frame: 149, input, themeName });
    held.cards.forEach((card, index) => {
      // Dense premises share their words, so tell them apart by their card.
      const words = getWords(held).filter(({ label, left, right }) => {
        const middle = (left + right) / 2;
        const isInside = middle > card.left && middle < card.right;
        return label === input.premises[index].text && isInside;
      });
      assert.equal(words.length, 1, name);
      assert.ok(words[0].left >= card.left + 4, name);
      assert.ok(words[0].right <= card.right - 4, name);
    });
  });
});
