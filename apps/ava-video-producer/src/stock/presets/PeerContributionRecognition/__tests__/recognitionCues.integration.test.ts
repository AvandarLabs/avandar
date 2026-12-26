import assert from "node:assert/strict";
import test from "node:test";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getUnion,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getLabels,
  getMakerAndColleague,
  getMakerName,
  RECOGNITION_INPUTS,
  RECOGNITION_NAMES,
  recognitionStage,
} from "./recognitionStage";
import type { Shot } from "../../GrievanceRemedyRetest/__tests__/makeMarkedStage";
import type { Input } from "../PeerContributionRecognition.schema";

type Point = { x: number; y: number };

const {
  drawShot,
  getMarkedBox,
  getMarkedInk,
  getMarkedPoint,
  getTheme,
  timingThemes,
} = recognitionStage;

function _getHand(shot: Readonly<Shot<Input>>): Point {
  return getMarkedPoint({
    ...shot,
    name: "data-pointing-hand",
    x: "cx",
    y: "cy",
  })!;
}

/** The edge of the chosen card: its middle line, corners and weight. */
function _getChosenCard(shot: Readonly<Shot<Input>>) {
  const tag = drawShot(shot)
    .split("<")
    .find((candidate) => {
      return candidate.includes("data-focused-object=");
    })!;
  const [x, y, width, height, radius, weight] = [
    "x",
    "y",
    "width",
    "height",
    "rx",
    "stroke-width",
  ].map((name) => {
    return Number(tag.match(new RegExp(` ${name}="([^"]*)"`))?.[1] ?? 0);
  });
  return { x, y, width, height, radius, weight };
}

/** How far a point is from the edge of a box with round corners. */
function _getEdgeDistance({
  point,
  card: { x, y, width, height, radius },
}: Readonly<{
  point: Point;
  card: ReturnType<typeof _getChosenCard>;
}>): number {
  const [right, down] = [
    Math.abs(point.x - (x + width / 2)) - (width / 2 - radius),
    Math.abs(point.y - (y + height / 2)) - (height / 2 - radius),
  ];
  const outside = Math.hypot(Math.max(right, 0), Math.max(down, 0));
  return Math.abs(outside + Math.min(Math.max(right, down), 0) - radius);
}

test("only the works without a word are there before f12", () => {
  RECOGNITION_NAMES.forEach((name) => {
    const input = RECOGNITION_INPUTS[name];
    [0, 6, 11.75].forEach((frame) => {
      const markup = drawShot({ frame, input });
      const painted = getMarkedInk({
        frame,
        input,
        name: "data-pointing-hand",
      });
      assert.deepEqual(painted, [], `${name} f${frame}`);
      input.contributions.forEach(({ id }) => {
        const card = getMarkedInk({
          frame,
          input,
          name: "data-work",
          value: id,
        });
        assert.ok(card.length > 0, `${name} f${frame} ${id}`);
      });
      assert.equal(getMakerName({ frame, input }), undefined);
      const lines =
        markup
          .replace(/<g data-artifact=.*?<\/g>/gu, "")
          .match(/<(?:path|circle|line)\b[^>]*>/gu) ?? [];
      assert.deepEqual(
        frame < 12 ? lines : [],
        [],
        `${name} f${frame} draws lines`,
      );
    });
  });
});

test("hand, face, body and name of a person come in as one", () => {
  timingThemes.forEach((themeName) => {
    [12, 14, 17, 20, 24, 27, 28].forEach((frame) => {
      const shot = { frame, themeName };
      const [maker, colleague] = [
        RECOGNITION_INPUTS.default.people.contributor,
        RECOGNITION_INPUTS.default.people.colleague,
      ].map((text) => {
        return getLabels({ ...shot, text }).at(-1)?.opacity ?? 0;
      });
      const parts = getMarkedInk({ ...shot, name: "data-person-part" });
      assert.ok(parts.length > 6, `${themeName} f${frame}`);
      parts.forEach(({ opacity, data }) => {
        const wanted = data["data-person-of"] === "maker" ? maker : colleague;
        assert.ok(
          opacity <= wanted + 1e-6,
          `${themeName} f${frame} ${data["data-person-part"]}`,
        );
        if (data["data-person-part"] !== "body") {
          assert.ok(Math.abs(opacity - wanted) <= 1e-6);
        }
      });
      if (frame >= 27) {
        assert.ok(Math.min(maker, colleague) >= 0.9, `${themeName} f${frame}`);
      }
    });
  });
});

test("the fingertip rests on the edge of the chosen work from f51 to f68", () => {
  RECOGNITION_NAMES.forEach((name) => {
    const input = RECOGNITION_INPUTS[name];
    timingThemes.forEach((themeName) => {
      const touched = [51, 60, 68].map((frame) => {
        const point = _getHand({ frame, input, themeName });
        const card = _getChosenCard({ frame, input, themeName });
        assert.ok(
          _getEdgeDistance({ point, card }) <= card.weight,
          `${name} ${themeName} f${frame}`,
        );
        return point;
      });
      assert.deepEqual(touched[0], touched[2], `${name} ${themeName}`);
    });
  });
});

test("the reach sets out at f28 and the hand is back at f82", () => {
  timingThemes.forEach((themeName) => {
    const [rest, start, out, back, later] = [27, 28, 32, 82, 150].map(
      (frame) => {
        return _getHand({ frame, themeName });
      },
    );
    assert.deepEqual(rest, start, themeName);
    assert.notDeepEqual(rest, out, themeName);
    assert.deepEqual(back, rest, themeName);
    assert.deepEqual(later, rest, themeName);
  });
});

/** Colors of the edges of all cards and of their titles, by work. */
function _getWorkColors(
  shot: Readonly<Shot<Input> & Readonly<{ input: Input }>>,
) {
  return shot.input.contributions.map(({ id, label }) => {
    const edge = getMarkedInk({
      ...shot,
      name: "data-work",
      value: id,
    }).at(-1);
    const [title] = getLabels({ ...shot, text: label });
    return [edge?.color, title?.fill];
  });
}

test("both works rest alike, and only the chosen one answers the touch", () => {
  (["changed", "changedFirst"] as const).forEach((name) => {
    const input = RECOGNITION_INPUTS[name];
    const chosen = input.contributions.findIndex(({ id }) => {
      return id === input.focusedContributionId;
    });
    const before = _getWorkColors({ frame: 49, input });
    assert.deepEqual(before[0], before[1], name);
    assert.ok(before[0][0], name);
    const after = _getWorkColors({ frame: 60, input });
    assert.deepEqual(after[1 - chosen], before[1 - chosen], name);
    assert.notEqual(after[chosen][0], before[chosen][0], name);
    assert.notEqual(after[chosen][1], before[chosen][1], name);
  });
});

test("the words open from f89 and are whole at f103", () => {
  RECOGNITION_NAMES.forEach((name) => {
    const input = RECOGNITION_INPUTS[name];
    const { text } = input.acknowledgment;
    timingThemes.forEach((themeName) => {
      const [before, first, whole] = [88.75, 89, 103].map((frame) => {
        return getLabels({ frame, input, themeName, text })[0]?.opacity ?? 0;
      });
      const where = `${name} ${themeName}`;
      assert.equal(before, 0, where);
      assert.ok(first > 0, where);
      assert.ok(whole >= 0.9, where);
      const boxes = getMarkedInk({
        frame: 88.75,
        input,
        themeName,
        name: "data-acknowledgment-box",
      });
      assert.deepEqual(boxes, [], where);
    });
  });
});

/** The head of the colleague, without its line. */
function _getSpeakerHead(shot: Readonly<Shot<Input>>): Box {
  const { place } = getMakerAndColleague(shot)[1];
  const radius = 7 * place.scaleX;
  const y = place.y - 14 * place.scaleY;
  return {
    left: place.x - radius,
    right: place.x + radius,
    top: y - radius,
    bottom: y + radius,
  };
}

test("spoken words hang on the speaker while they open, and a note does not", () => {
  RECOGNITION_NAMES.forEach((name) => {
    const input = RECOGNITION_INPUTS[name];
    getQuarterFrames({ from: 89, to: 104 }).forEach((frame) => {
      const where = `${name} f${frame}`;
      const tail = getMarkedInk({ frame, input, name: "data-speech-tail" });
      if (input.acknowledgment.form === "note") {
        assert.deepEqual(tail, [], where);
        return;
      }
      const reach = getUnion(tail)!;
      const head = _getSpeakerHead({ frame, input });
      const box = getMarkedBox({
        frame,
        input,
        name: "data-acknowledgment-box",
      })!;
      assert.ok(reach.top <= box.bottom, where);
      assert.ok(reach.right <= head.left, where);
      assert.ok(head.left - reach.right <= 16, where);
      assert.ok(reach.bottom >= head.top - 12, where);
      assert.ok(reach.bottom <= head.bottom, where);
    });
  });
});

test("the maker's name answers at f104 and is readable to the end", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    getQuarterFrames({ from: 104, to: 118 })
      .concat([130, 150, 165])
      .forEach((frame) => {
        const { fill, opacity } = getMakerName({ frame, themeName })!;
        assert.ok(opacity >= 0.9, `${themeName} f${frame}`);
        assert.ok(
          getPaintedContrast({ fill, opacity, ground }) >= 4.5,
          `${themeName} f${frame}`,
        );
      });
  });
  const [before, still, after] = [90, 103.5, 114].map((frame) => {
    return getMakerName({ frame })!.fill;
  });
  assert.equal(before, still);
  assert.notEqual(after, before);
  assert.deepEqual(
    getMarkedInk({ frame: 103.5, name: "data-credit" }),
    [],
    "credit before its cue",
  );
  timingThemes.forEach((themeName) => {
    const credit = getMarkedInk({
      frame: 115,
      themeName,
      name: "data-credit",
    });
    assert.ok(credit.length > 0, themeName);
  });
});

test("each name stands centered right under its own person", () => {
  RECOGNITION_NAMES.forEach((name) => {
    const input = RECOGNITION_INPUTS[name];
    const people = getMakerAndColleague({ frame: 150, input });
    [input.people.contributor, input.people.colleague].forEach(
      (text, index) => {
        const label = getLabels({ frame: 150, input, text }).at(-1)!;
        const { x, y, scaleY } = people[index].place;
        assert.ok(Math.abs((label.left + label.right) / 2 - x) <= 1.5, name);
        const gap = label.top - (y + 25 * scaleY);
        assert.ok(gap > 2 && gap <= 28, `${name} ${gap}`);
      },
    );
  });
});

test("nobody's name is added when the words arrive", () => {
  RECOGNITION_NAMES.forEach((name) => {
    const input = RECOGNITION_INPUTS[name];
    [input.people.contributor, input.people.colleague].forEach((text) => {
      const [early, late] = [50, 165].map((frame) => {
        return getLabels({ frame, input, text }).length;
      });
      assert.equal(late, early, name);
    });
  });
});
