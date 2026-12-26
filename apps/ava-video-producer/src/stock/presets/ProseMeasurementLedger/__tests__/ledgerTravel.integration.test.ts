import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { mountInDom } from "../../OfflineLedger/__tests__/mountInDom";
import {
  type Box,
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { getSentenceGlyphsFromInput } from "../getSentenceGlyphsFromInput";
import { METADATA } from "../ProseMeasurementLedger.metadata";
import { ProseSemanticRoles } from "../ProseSemanticRoles";
import {
  getCard,
  getCardTexts,
  getContent,
  getTexts,
  LEDGER_INPUTS,
  LEDGER_NAMES,
  ledgerStage,
  ROLE_NAMES,
} from "./ledgerStage";
import type { Shot } from "../../GrievanceRemedyRetest/__tests__/makeMarkedStage";
import type { Input } from "../ProseMeasurementLedger.schema";
import type { ProseSemanticRole } from "../ProseSemanticRoles";

const { drawShot, getMarkedInk, getMarkedBox, timingThemes } = ledgerStage;
const ROLES = ProseSemanticRoles.values;
/** The frames the default parts leave their sentence on. */
const DEFAULT_CUES: Record<ProseSemanticRole, number> = {
  subject: 53,
  qualifier: 63,
  value: 70,
  unit: 76,
  metric: 83,
  period: 92,
};

function _getSentence(input: Input): string {
  return input.fragments.map(prop("text")).join("");
}

/** The words that stand over each mark of a role, read by their places. */
function _getMarkedWords({
  role,
  ...shot
}: Shot<Input> & Readonly<{ input: Input; role: string }>): string {
  const marks = getMarkedInk({
    ...shot,
    name: "data-source-span",
    value: role,
  });
  return getSentenceGlyphsFromInput(shot.input)
    .filter(({ x, y, width }) => {
      return marks.some(({ left, right, top }) => {
        const center = x + width / 2;
        return center > left && center < right && top > y && top < y + 12;
      });
    })
    .map(prop("text"))
    .join("")
    .trim();
}

/** The first frame a role's card is seen on, in quarters. */
function _getCue({
  role,
  ...shot
}: Omit<Shot<Input>, "frame"> & Readonly<{ role: ProseSemanticRole }>) {
  return getQuarterFrames({ from: 50, to: 101 }).find((frame) => {
    return getCard({ ...shot, frame, role }) !== undefined;
  });
}

test("the parts leave in reading order, and the number's three parts as one event", () => {
  timingThemes.forEach((themeName) => {
    ROLES.forEach((role) => {
      const cue = _getCue({ input: LEDGER_INPUTS.default, themeName, role });
      assert.equal(cue, DEFAULT_CUES[role], `${themeName} ${role}`);
    });
  });
  const getOrder = (input: Input) => {
    return [...ROLES]
      .map((role) => {
        return { role, cue: _getCue({ input, role })! };
      })
      .sort((one, other) => {
        return one.cue - other.cue;
      });
  };
  const reordered = getOrder(LEDGER_INPUTS.reordered);
  assert.deepEqual(reordered.map(prop("role")), [
    ...["value", "unit", "qualifier"],
    ...["subject", "metric", "period"],
  ]);
  assert.equal(reordered[0].cue, 53);
  assert.ok(reordered[2].cue - reordered[0].cue <= 14);
  assert.deepEqual(getOrder(LEDGER_INPUTS.connected).map(prop("role")), [
    ...["period", "subject", "metric"],
    ...["qualifier", "value", "unit"],
  ]);
});

test("each part starts right at its word", () => {
  LEDGER_NAMES.forEach((name) => {
    const input = LEDGER_INPUTS[name];
    ROLES.forEach((role) => {
      const part = input.fragments.findIndex((fragment) => {
        return fragment.role === role;
      });
      const start =
        _getSentence({ ...input, fragments: input.fragments.slice(0, part) })
          .length + input.fragments[part].contentStart;
      const word = getSentenceGlyphsFromInput(input).find(({ end }) => {
        return end > start;
      })!;
      const cue = _getCue({ input, role })!;
      const card = getCard({ frame: cue, input, role })!;
      const where = `${name} ${role} ${card.left} ${word.x}`;
      // The cue frame already shows a first trace of the way.
      assert.ok(card.left <= word.x + 8 && card.right > word.x, where);
      const lowest = Math.max(
        ...getSentenceGlyphsFromInput(input).map(prop("y")),
      );
      assert.ok(card.top - lowest > 8 && card.top - lowest < 40, where);
    });
  });
});

test("a field's name and value travel as one card and rest by f101", () => {
  (["default", "reordered", "dense"] as const).forEach((name) => {
    const input = LEDGER_INPUTS[name];
    ROLES.forEach((role) => {
      const cue = _getCue({ input, role })!;
      const getOffsets = (frame: number) => {
        const card = getCard({ frame, input, role })!;
        return getCardTexts({ frame, input, role }).map((text) => {
          return [
            text.label,
            (text.left - card.left).toFixed(2),
            (text.top - card.top).toFixed(2),
          ];
        });
      };
      const settled = getOffsets(113);
      assert.deepEqual(
        settled.map(([label]) => {
          return label;
        }),
        [ROLE_NAMES[role], getContent({ input, role })],
      );
      [cue, cue + 1, cue + 3, cue + 5, cue + 8].forEach((frame) => {
        assert.deepEqual(
          getOffsets(frame),
          settled,
          `${name} ${role} f${frame}`,
        );
      });
    });
  });
  timingThemes.forEach((themeName) => {
    LEDGER_NAMES.forEach((name) => {
      const input = LEDGER_INPUTS[name];
      ROLES.forEach((role) => {
        const at = (frame: number) => {
          return getCardTexts({ frame, input, themeName, role });
        };
        assert.deepEqual(at(101), at(113), `${name} ${themeName} ${role}`);
        assert.equal(at(101).length, 2);
        at(101).forEach(({ opacity }) => {
          assert.ok(opacity >= 0.9, `${name} ${themeName} ${role}`);
        });
        const field = getMarkedBox({
          ...{ frame: 28, input, themeName },
          name: "data-empty-field",
          value: role,
        })!;
        const card = getCard({ frame: 101, input, themeName, role })!;
        const gaps = [card.left - field.left, card.bottom - field.bottom];
        gaps.forEach((gap) => {
          assert.ok(Math.abs(gap) <= 4, `${name} ${role} lands ${gap}`);
        });
      });
    });
  });
});

test("a traveling card strikes no letter, no filled field and no other card", () => {
  LEDGER_NAMES.forEach((name) => {
    const input = LEDGER_INPUTS[name];
    const letters = getTexts({ frame: 50, input });
    (["classic", "slow", "spring"] as const)
      .filter((themeName) => {
        return themeName === "classic" || timingThemes.includes(themeName);
      })
      .forEach((themeName) => {
        getQuarterFrames({ from: 53, to: 101 }).forEach((frame) => {
          const cards = ROLES.flatMap((role) => {
            const card = getCard({ frame, input, themeName, role });
            return card ? [{ role, card }] : [];
          });
          cards.forEach(({ role, card }, index) => {
            const where = `${name} ${themeName} ${role} f${frame}`;
            const inner: Box = {
              left: card.left + 1,
              top: card.top + 1,
              right: card.right - 1,
              bottom: card.bottom - 1,
            };
            letters.forEach((letter) => {
              assert.ok(!isOverlapping(inner, letter), `${where} letter`);
            });
            cards.slice(index + 1).forEach((other) => {
              assert.ok(!isOverlapping(inner, other.card), `${where} card`);
            });
          });
        });
      });
  });
});

test("the number, its qualifier and its unit are held by one frame of their own", () => {
  timingThemes.forEach((themeName) => {
    LEDGER_NAMES.forEach((name) => {
      const shot = { frame: 113, input: LEDGER_INPUTS[name], themeName };
      const group = getMarkedBox({ ...shot, name: "data-measure-group" })!;
      ROLES.forEach((role) => {
        const isPart = ["qualifier", "value", "unit"].includes(role);
        const card = getCard({ ...shot, role })!;
        assert.equal(isInside(card, group), isPart, `${name} ${role}`);
        assert.equal(isOverlapping(card, group), isPart, `${name} ${role}`);
      });
    });
  });
});
