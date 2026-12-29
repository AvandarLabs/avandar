import assert from "node:assert/strict";
import test from "node:test";
import {
  getWordContrastsFromMarkup,
  listFaintWords,
} from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getPaintedInkFromMarkup,
  getUnion,
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  drawReunion,
  getMarkedInk,
  getPeople,
  LONG_NAMES,
  REUNION_INPUT_NAMES,
  REUNION_INPUTS,
  reunionStage,
} from "./reunionStage";

const { getTheme, paintThemes } = reunionStage;
const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };
/** Classic, and the themes that draw their lines in another way. */
const LINE_THEMES = paintThemes.filter((name) => {
  const { stroke, sketch } = getTheme(name).semantic;
  const classic = getTheme("classic").semantic;
  return (
    name === "classic" ||
    JSON.stringify([stroke, sketch]) !==
      JSON.stringify([classic.stroke, classic.sketch])
  );
});

REUNION_INPUT_NAMES.forEach((name) => {
  test(`no words run into words, lines or people: ${name}`, () => {
    const input = REUNION_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [30, 45, 60, 80, 90, 119].forEach((frame) => {
        const markup = drawReunion({ frame, input, themeName });
        const where = `${themeName} f${frame}`;
        assert.deepEqual(listWordClashes({ markup }), [], where);
      });
    });
  });
});

test("everything painted is on the stage", () => {
  REUNION_INPUT_NAMES.forEach((name) => {
    const input = REUNION_INPUTS[name];
    LINE_THEMES.forEach((themeName) => {
      [36, 54, 90, 119].forEach((frame) => {
        const ink = getPaintedInkFromMarkup(
          drawReunion({ frame, input, themeName }),
        );
        ink.forEach((box) => {
          assert.ok(isInside(box, STAGE), `${themeName} ${name} f${frame}`);
        });
      });
    });
  });
});

test("words stay inside their own card", () => {
  paintThemes.forEach((themeName) => {
    [30, 60].forEach((frame) => {
      const markup = drawReunion({
        frame,
        themeName,
        input: REUNION_INPUTS.dense,
      });
      const cards = getMarkedInk({ markup, name: "data-invitation-card" });
      assert.ok(cards.length > 0);
      const { heading } = REUNION_INPUTS.dense.invitationLabels;
      const words = getWordsFromMarkup(markup).filter(({ label }) => {
        return label === heading;
      });
      assert.equal(words.length, 2, themeName);
      words.forEach((word) => {
        const isHeld = cards.some((card) => {
          return isInside(word, card);
        });
        assert.ok(isHeld, `${themeName} f${frame}`);
      });
    });
  });
});

test("everybody waits outside the canopy and gathers under it", () => {
  REUNION_INPUT_NAMES.forEach((name) => {
    const input = REUNION_INPUTS[name];
    LINE_THEMES.forEach((themeName) => {
      const read = (frame: number) => {
        const markup = drawReunion({ frame, input, themeName });
        const roof = getUnion(
          getMarkedInk({ markup, name: "data-meeting-roof" }),
        );
        assert.ok(roof, "the meeting place has a roof");
        return {
          roof,
          people: getPeople({ markup, hasSmoothLines: false }).map(
            ({ ink }) => {
              return getUnion(ink)!;
            },
          ),
        };
      };
      const before = read(70);
      before.people.forEach(({ left, right }) => {
        const { roof } = before;
        assert.ok(
          right < roof.left || left > roof.right,
          `${themeName} ${name}`,
        );
      });
      const after = read(119);
      after.people.forEach(({ left, right }) => {
        const { roof } = after;
        assert.ok(
          left >= roof.left && right <= roof.right,
          `${themeName} ${name}`,
        );
      });
    });
  });
});

test("a head's height stays free under the roof, and nobody touches a post", () => {
  REUNION_INPUT_NAMES.forEach((name) => {
    const input = REUNION_INPUTS[name];
    LINE_THEMES.forEach((themeName) => {
      const step = themeName === "classic" ? 1 : 6;
      getQuarterFrames({ from: 71, to: 119 })
        .filter((_, index) => {
          return index % step === 0;
        })
        .forEach((frame) => {
          const where = `${themeName} ${name} f${frame}`;
          const markup = drawReunion({ frame, input, themeName });
          const roof = getUnion(
            getMarkedInk({ markup, name: "data-meeting-roof" }),
          )!;
          const supports = getMarkedInk({
            markup,
            name: "data-meeting-support",
          });
          const cards = getMarkedInk({ markup, name: "data-invitation" });
          assert.ok(roof && supports.length > 0, where);
          const people = getPeople({ markup, hasSmoothLines: false });
          people.forEach(({ ink, head }) => {
            const highest = getUnion(ink)!.top;
            const needed = head.bottom - head.top;
            assert.ok(needed > 0, where);
            assert.ok(highest - roof.bottom >= needed - 1e-6, where);
            const isStruck = ink.some((part) => {
              return [...supports, ...cards].some((other) => {
                return isOverlapping(part, other);
              });
            });
            assert.ok(!isStruck, where);
          });
          people.forEach(({ ink }, index) => {
            const isTouching = people.slice(index + 1).some((other) => {
              return isOverlapping(getUnion(ink)!, getUnion(other.ink)!);
            });
            assert.ok(!isTouching, `${where} people apart`);
          });
        });
    });
  });
});

test("a reach is short and touches nothing but its own card", () => {
  REUNION_INPUT_NAMES.forEach((name) => {
    const input = REUNION_INPUTS[name];
    getQuarterFrames({ from: 28, to: 58 }).forEach((frame) => {
      const where = `${name} f${frame}`;
      const markup = drawReunion({ frame, input });
      const cards = getMarkedInk({ markup, name: "data-invitation" });
      getPeople({ markup }).forEach(({ id, ink, arms }, index) => {
        const isLead = input.groups.some(({ members }) => {
          return members[0].id === id;
        });
        const group = index < input.groups[0].members.length ? 0 : 1;
        cards.forEach((card) => {
          const isOwn = card.data["data-invitation"] === input.groups[group].id;
          const isStruck = ink.some((part) => {
            return isOverlapping(part, card);
          });
          assert.ok(!isStruck || (isLead && isOwn), where);
        });
        arms.forEach(([shoulder, , hand]) => {
          const reach = Math.hypot(hand.x - shoulder.x, hand.y - shoulder.y);
          assert.ok(reach <= 50, `${where} ${reach}`);
        });
      });
    });
  });
});

test("words can be read on what they stand on, in light themes too", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "changed"] as const).forEach((name) => {
      [20, 36, 54, 119].forEach((frame) => {
        const markup = drawReunion({
          frame,
          themeName,
          input: REUNION_INPUTS[name],
        });
        const where = `${themeName} ${name} f${frame}`;
        assert.deepEqual(listFaintWords({ markup, ground }), [], where);
      });
    });
  });
});

test("the meeting title steps back behind the cards", () => {
  const { invitationLabels, meetingLabel } = REUNION_INPUTS.default;
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [20, 45, 119].forEach((frame) => {
      const words = getWordContrastsFromMarkup({
        markup: drawReunion({ frame, themeName }),
        ground,
      });
      const title = words.find(({ label }) => {
        return label === meetingLabel;
      })!;
      const cards = words.filter(({ label }) => {
        return Object.values(invitationLabels).includes(label);
      });
      assert.equal(cards.length, 2);
      // Where the muted color is no quieter, the title is ordinary text.
      const usual = words.find(({ label }) => {
        return label === REUNION_INPUTS.default.scenarioCaption;
      })!;
      const loudest = Math.max(
        usual.contrast,
        ...cards.map(({ contrast }) => {
          return contrast;
        }),
      );
      const where = `${themeName} f${frame}`;
      assert.ok(title.contrast <= loudest + 0.01, where);
      if (themeName === "classic") {
        assert.ok(title.contrast < Math.min(usual.contrast, 6), where);
      }
    });
  });
});

test("a name keeps its words whole where they have room", () => {
  const input = REUNION_INPUTS.longNames;
  ["classic", "avandar"].forEach((themeName) => {
    [30, 90, 119].forEach((frame) => {
      const markup = drawReunion({ frame, input, themeName });
      const lines = [...markup.matchAll(/<tspan[^>]*>([^<]*)/g)];
      const painted = lines.flatMap(([, line]) => {
        return line.trim().split(" ");
      });
      LONG_NAMES.join(" ")
        .split(" ")
        .forEach((word) => {
          assert.ok(
            painted.includes(word),
            `${themeName} f${frame} ${word} is broken`,
          );
        });
    });
  });
});
