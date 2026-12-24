import assert from "node:assert/strict";
import test from "node:test";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import {
  getDistance,
  getPaintedInkFromMarkup,
  getUnion,
  isOverlapping,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { PAINT_THEMES, REFERRAL_INPUTS, referralStage } from "./referralStage";
import type { Input } from "../ReferralReturnAcknowledgement.schema";

const { draw } = referralStage;
const BUILT_IN = ["classic", "avandar", "figtree-studio", "inter-studio"];

/** The marks and letters of a frame, without the service areas under them. */
function _getPaint(markup: string): { ink: Ink[]; letters: Box[] } {
  return {
    ink: getPaintedInkFromMarkup(markup).filter(({ data }) => {
      return data["data-service-area"] === undefined;
    }),
    letters: getDrawnStockPaintFromMarkup(markup).texts.map(
      getLetterBoxFromDrawnText,
    ),
  };
}

/** Each message against all paint but its own pocket and track. */
function _assertMessagesClear({
  input,
  themeName,
  frame,
  least,
}: Readonly<{
  input: Input;
  themeName: string;
  frame: number;
  least: number;
}>): void {
  const { ink, letters } = _getPaint(draw({ frame, input, themeName }));
  input.referrals.forEach(({ id }) => {
    const isOwn = ({ data }: Ink) => {
      return data["data-message"] === id || data["data-return-track"] === id;
    };
    const message = getUnion(
      ink.filter(({ data }) => {
        return data["data-message"] === id;
      }),
    );
    if (!message) {
      return;
    }
    const foreign: Box[] = [
      ...ink.filter((mark) => {
        return !isOwn(mark);
      }),
      ...letters,
    ];
    foreign.forEach((mark) => {
      const distance = getDistance(message, mark);
      assert.ok(
        distance >= least,
        `${themeName} f${frame} ${id}: ${distance} to ${JSON.stringify(mark)}`,
      );
    });
  });
}

test("a message keeps its distance from everything but its own track", () => {
  const five = REFERRAL_INPUTS.fiveReturns;
  const dense = REFERRAL_INPUTS.fiveDense;
  Array.from({ length: 34 }, (_, index) => {
    return index + 80;
  }).forEach((frame) => {
    [five, dense, REFERRAL_INPUTS.fiveWithoutLedger].forEach((input) => {
      _assertMessagesClear({ input, themeName: "classic", frame, least: 4 });
    });
  });
  PAINT_THEMES.forEach((themeName) => {
    const least = BUILT_IN.includes(themeName) ? 4 : 0.5;
    [five, dense, REFERRAL_INPUTS.denseWithoutLedger].forEach((input) => {
      [86, 97, 150].forEach((frame) => {
        _assertMessagesClear({ input, themeName, frame, least });
      });
    });
  });
});

test("a docked message sits in the pocket that was empty before it", () => {
  const input = REFERRAL_INPUTS.default;
  const getPocket = (frame: number) => {
    return getUnion(
      getPaintedInkFromMarkup(draw({ frame, input })).filter(({ data }) => {
        return data["data-return-pocket"] === "r1";
      }),
    );
  };
  const pocket = getPocket(40);
  assert.ok(pocket);
  assert.deepEqual(getPocket(150), pocket);
  const getMessage = (frame: number) => {
    return getUnion(
      getPaintedInkFromMarkup(draw({ frame, input })).filter(({ data }) => {
        return data["data-message"] === "r1";
      }),
    );
  };
  assert.equal(getMessage(40), undefined);
  const message = getMessage(150);
  assert.ok(message);
  assert.ok(Math.abs(message.left - 228) <= 1);
  const middle = (box: Box) => {
    return (box.top + box.bottom) / 2;
  };
  assert.ok(Math.abs(middle(message) - middle(pocket)) <= 1);
  assert.ok(pocket.left < message.left && pocket.left > message.left - 6);
});

test("no words run into other words, marks or the edge in any theme", () => {
  const check = ({
    input,
    themeName,
    frame,
  }: Readonly<{ input: Input; themeName: string; frame: number }>) => {
    const { ink, letters } = _getPaint(draw({ frame, input, themeName }));
    letters.forEach((box, index) => {
      const where = `${themeName} f${frame} ${JSON.stringify(box)}`;
      assert.ok(box.left >= 0 && box.right <= 960, where);
      assert.ok(box.top >= 0 && box.bottom <= 600, where);
      letters.slice(index + 1).forEach((other) => {
        assert.ok(
          !isOverlapping(box, other),
          `${where} / ${JSON.stringify(other)}`,
        );
      });
      ink.forEach((mark) => {
        assert.ok(
          !isOverlapping(box, mark),
          `${where} / ${JSON.stringify(mark)}`,
        );
      });
    });
  };
  Object.entries(REFERRAL_INPUTS).forEach(([name, input]) => {
    Array.from({ length: 21 }, (_, index) => {
      return 20 + index * 5;
    }).forEach((frame) => {
      check({ input, themeName: "classic", frame });
    });
    if (["default", "fiveDense", "denseWithoutLedger"].includes(name)) {
      PAINT_THEMES.forEach((themeName) => {
        [30, 53, 150].forEach((frame) => {
          check({ input, themeName, frame });
        });
      });
    }
  });
});

test("the default footer breaks only between words", () => {
  const { copy } = REFERRAL_INPUTS.default;
  BUILT_IN.forEach((themeName) => {
    const { texts } = getDrawnStockPaintFromMarkup(
      draw({ frame: 150, input: REFERRAL_INPUTS.default, themeName }),
    );
    Object.values(copy).forEach((label) => {
      const text = texts.find((candidate) => {
        return candidate.label === label;
      });
      assert.ok(text, label);
      const words = text.lines.flatMap((line) => {
        return (line.text ?? "").trim().split(" ");
      });
      assert.deepEqual(words, label.split(" "), themeName);
    });
  });
});
