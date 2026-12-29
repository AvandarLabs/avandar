import assert from "node:assert/strict";
import test from "node:test";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { TextContrast } from "../../../../videoTheme/TextContrast/TextContrast";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import {
  getDistance,
  getPaintedInkFromMarkup,
  getUnion,
  isOverlapping,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { PAINT_THEMES, REFERRAL_INPUTS, referralStage } from "./referralStage";
import type { Input } from "../ReferralReturnAcknowledgement.schema";

const { draw } = referralStage;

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

/** Each message against all paint but its own pocket and return track. */
function _assertMessagesClear({
  input,
  themeName,
  frame,
}: Readonly<{ input: Input; themeName: string; frame: number }>): void {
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
        distance >= 4,
        `${themeName} f${frame} ${id}: ${distance} to ${JSON.stringify(mark)}`,
      );
    });
  });
}

test("a message keeps its distance from everything but its own track", () => {
  const five = REFERRAL_INPUTS.fiveReturns;
  const dense = REFERRAL_INPUTS.fiveDense;
  getQuarterFrames({ from: 84, to: 111 }).forEach((frame) => {
    [five, dense].forEach((input) => {
      _assertMessagesClear({ input, themeName: "classic", frame });
    });
  });
  PAINT_THEMES.forEach((themeName) => {
    [five, dense, REFERRAL_INPUTS.denseWithoutLedger].forEach((input) => {
      [84.25, 86.75, 97.5, 150].forEach((frame) => {
        _assertMessagesClear({ input, themeName, frame });
      });
    });
  });
});

test("each referral's way out is drawn under its person in every layout", () => {
  Object.entries(REFERRAL_INPUTS).forEach(([name, input]) => {
    PAINT_THEMES.forEach((themeName) => {
      const where = `${name} ${themeName}`;
      const ink = getPaintedInkFromMarkup(
        draw({ frame: 60, input, themeName }),
      );
      const find = ({ mark, id }: Readonly<{ mark: string; id: string }>) => {
        const box = getUnion(
          ink.filter(({ data }) => {
            return data[mark] === id;
          }),
        );
        assert.ok(box, `${where}: ${mark} ${id}`);
        return box;
      };
      input.referrals.forEach(({ id }) => {
        const wayOut = find({ mark: "data-outbound-track", id });
        const wayBack = find({ mark: "data-return-track", id });
        // It joins the two places people stand at.
        assert.ok(wayOut.left <= 160 && wayOut.right >= 660, where);
        // Feet stand on it, and it is never the return track.
        const person = find({ mark: "data-person-id", id });
        assert.ok(Math.abs(person.bottom - wayOut.top) <= 6, where);
        const gap = wayBack.top - wayOut.bottom;
        assert.ok(gap >= 1.5, `${where}: ${gap} between the tracks`);
      });
    });
  });
});

test("the followed journey stands out from everything else that travels", () => {
  const getContrast = ({
    fill,
    themeName,
  }: Readonly<{ fill: string; themeName: string }>) => {
    const { surface } = referralStage.getTheme(themeName).semantic.color;
    return TextContrast.getContrastRatioFromColors({
      foreground: fill,
      background: surface,
    });
  };
  PAINT_THEMES.forEach((themeName) => {
    (["return-message", "person-journey"] as const).forEach((emphasis) => {
      const input = { ...REFERRAL_INPUTS.fiveReturns, emphasis };
      const markup = draw({ frame: 150, input, themeName });
      const [message] = markup.match(/<g data-message=[^>]*><rect[^>]*>/) ?? [];
      const person = markup.match(/data-person-id[^>]*>(.*?)<\/g>/)?.[1];
      const getStrength = (paint: string | undefined) => {
        const fill = paint?.match(/(?:fill|stroke)="(#[^"]*)"/)?.[1];
        const alpha = paint?.match(/ opacity="([^"]*)"/)?.[1] ?? 1;
        assert.ok(fill, `${themeName}: ${paint}`);
        return Number(alpha) * getContrast({ fill, themeName });
      };
      const strengths = [getStrength(message), getStrength(person)];
      const [followed, other] =
        emphasis === "return-message" ? strengths : [...strengths].reverse();
      assert.ok(
        followed > other,
        `${themeName} ${emphasis}: ${followed} over ${other}`,
      );
    });
  });
});

test("every label follows the theme's type scale as far as it has room", () => {
  const getSizes = (themeName: string): number[] => {
    const input = REFERRAL_INPUTS.default;
    const markup = draw({ frame: 110, input, themeName });
    const sizes = [...markup.matchAll(/font-size="([^"]*)"/g)].map(
      ([, size]) => {
        return Number(size);
      },
    );
    return [...new Set(sizes)].sort((one, other) => {
      return one - other;
    });
  };
  assert.deepEqual(getSizes("classic"), [12, 14, 16, 18]);
  assert.deepEqual(getSizes("every-step-at-12"), [12]);
  assert.deepEqual(getSizes("every-step-at-20").slice(-1), [20]);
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

test("the default's labels break only between words in any theme", () => {
  const { default: input, withoutLedger } = REFERRAL_INPUTS;
  PAINT_THEMES.forEach((themeName) => {
    [
      { drawn: input, frame: 150 },
      { drawn: withoutLedger, frame: 30 },
      { drawn: withoutLedger, frame: 85 },
      { drawn: withoutLedger, frame: 150 },
    ].forEach(({ drawn, frame }) => {
      const { texts } = getDrawnStockPaintFromMarkup(
        draw({ frame, input: drawn, themeName }),
      );
      const labels = texts.filter(({ label }) => {
        return label !== undefined;
      });
      assert.ok(labels.length > 0, themeName);
      labels.forEach(({ label = "", lines }) => {
        const words = lines.flatMap(({ text }) => {
          return (text ?? "").trim().split(" ");
        });
        assert.deepEqual(words, label.split(" "), `${themeName} f${frame}`);
      });
      if (drawn.showLedger) {
        Object.values(input.copy).forEach((text) => {
          assert.ok(
            labels.some(({ label }) => {
              return label === text;
            }),
            `${themeName}: ${text}`,
          );
        });
      }
    });
  });
});
