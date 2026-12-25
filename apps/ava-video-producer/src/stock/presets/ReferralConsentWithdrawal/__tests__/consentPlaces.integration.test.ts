import assert from "node:assert/strict";
import test from "node:test";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { mountInDom } from "../../OfflineLedger/__tests__/mountInDom";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { METADATA } from "../ReferralConsentWithdrawal.metadata";
import {
  CONSENT_INPUTS,
  CONSENT_NAMES,
  consentStage,
  drawConsent,
  getMarkedBox,
  getMarkedInk,
} from "./consentStage";

const { getTheme, paintThemes } = consentStage;
const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };
/** The receipts keep the room they always had, so only their box is checked. */
const RECEIPTS_TOP = 520;

CONSENT_NAMES.forEach((name) => {
  test(`no words run into words, lines or the edge in any theme: ${name}`, () => {
    const input = CONSENT_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [30, 45, 68, 150].forEach((frame) => {
        const markup = drawConsent({ frame, input, themeName });
        const clashes = listWordClashes({ markup }).filter((clash) => {
          const [, top] = /" [\d.-]+ ([\d.-]+)/.exec(clash)!;
          return Number(top) < RECEIPTS_TOP;
        });
        assert.deepEqual(clashes, [], `${name} ${themeName} f${frame}`);
      });
    });
  });
});

test("the words of a card and of a turning slip stay on it", () => {
  (["default", "dense", "threeStopped"] as const).forEach((name) => {
    const input = CONSENT_INPUTS[name];
    getQuarterFrames({ from: 35, to: 78 }).forEach((frame) => {
      const cards = [
        ...input.permissions.map(({ id }) => {
          return getMarkedBox({ frame, input, name: "data-slip", value: id })!;
        }),
        ...input.plannedContacts.map(({ id }) => {
          return getMarkedBox({
            frame,
            input,
            name: "data-contact-card",
            value: id,
          })!;
        }),
      ];
      getWordsFromMarkup(drawConsent({ frame, input }))
        .filter(({ top }) => {
          return top > 126 && top < 490;
        })
        .forEach((word) => {
          assert.ok(
            cards.some((card) => {
              return isInside(word, card);
            }),
            `${name} f${frame} ${word.label}`,
          );
        });
    });
  });
});

test("cards, slips and the record never touch each other", () => {
  CONSENT_NAMES.forEach((name) => {
    const input = CONSENT_INPUTS[name];
    ["classic", "wildest-lines", "thickest-lines"].forEach((themeName) => {
      getQuarterFrames({ from: 58, to: 110 }).forEach((frame) => {
        const shot = { frame, input, themeName };
        const boxes = [
          ...input.permissions.map(({ id }) => {
            return getMarkedBox({ ...shot, name: "data-slip", value: id })!;
          }),
          ...input.plannedContacts.map(({ id }) => {
            return getMarkedBox({
              ...shot,
              name: "data-contact-card",
              value: id,
            })!;
          }),
          ...(input.priorRecords.length > 0
            ? [getMarkedBox({ ...shot, name: "data-record" })!]
            : []),
        ];
        boxes.forEach((box, index) => {
          assert.ok(isInside(box, STAGE), `${name} ${themeName} f${frame}`);
          boxes.slice(index + 1).forEach((other) => {
            assert.ok(
              !isOverlapping(box, other),
              `${name} ${themeName} f${frame}`,
            );
          });
        });
      });
    });
  });
});

test("nobody walks through a card, a hold place, a link or a word", () => {
  CONSENT_NAMES.forEach((name) => {
    const input = CONSENT_INPUTS[name];
    ["classic", "thickest-lines", "slow-tempo"].forEach((themeName) => {
      getQuarterFrames({ from: 35, to: 110 }).forEach((frame) => {
        const shot = { frame, input, themeName };
        const people = ["participant", "worker"].map((value) => {
          return getMarkedBox({ ...shot, name: "data-person", value })!;
        });
        const others = [
          ...[
            "data-slip",
            "data-contact-card",
            "data-tray",
            "data-link",
          ].flatMap((mark) => {
            return getMarkedInk({ ...shot, name: mark });
          }),
          ...getWordsFromMarkup(drawConsent(shot)),
        ];
        people.forEach((person) => {
          const struck = others.filter((other) => {
            return isOverlapping(person, other);
          });
          assert.deepEqual(struck, [], `${name} ${themeName} f${frame}`);
          assert.ok(isInside(person, STAGE), `${name} ${themeName} f${frame}`);
        });
      });
    });
  });
});

test("every word is readable on its own card in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [30, 45, 68, 150].forEach((frame) => {
      const faint = listFaintWords({
        markup: drawConsent({ frame, themeName }),
        ground,
      }).filter(({ top }) => {
        return top < RECEIPTS_TOP;
      });
      assert.deepEqual(faint, [], `${themeName} f${frame}`);
    });
  });
});

test("a link that still stands is never stronger than the withdrawn one", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const getStrength = (value: string): number => {
      return Math.max(
        ...getMarkedInk({
          frame: 150,
          themeName,
          name: "data-link",
          value,
        }).map(({ color, opacity }) => {
          return getPaintedContrast({ fill: color, opacity, ground });
        }),
      );
    };
    assert.ok(getStrength("learning") >= 1.5, `${themeName} is visible`);
    assert.ok(
      getStrength("learning") <= getStrength("housing") + 0.01,
      themeName,
    );
  });
});

test("any order of frames in one mounted picture gives the same picture", async (context) => {
  const tree = mountInDom(context);
  const frames = [0, 36, 41, 52, 60, 68.25, 76, 92, 108, 118, 150, 179];
  const order = [...frames, ...[...frames].reverse(), 84.5, 39, 101];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = consentStage.makeElement({
      frame,
      input: CONSENT_INPUTS.threeStopped,
    });
    assert.equal(
      await tree.draw(element),
      await tree.drawFresh(element),
      `f${frame}`,
    );
  }, Promise.resolve());
});

test("the described beats follow each other and name the real cues", () => {
  const beats = METADATA.motionBeats;
  beats.slice(1).forEach(({ startFrame }, index) => {
    assert.equal(startFrame, beats[index].endFrame + 1);
  });
  assert.deepEqual(
    beats.map(({ startFrame }) => {
      return startFrame;
    }),
    [0, 36, 60, 118],
  );
});
