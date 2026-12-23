/** What the titles, the address and the brief say, and when. */
import assert from "node:assert/strict";
import { propEq } from "@avandar/utils";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import {
  isInside,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  getBriefTexts,
  getCutouts,
  getNames,
  getTexts,
  INPUTS,
  readFrame,
  testUnderEveryTheme,
  type HandoffFrame,
  type InputName,
} from "./handoffStage";
import type { DrawnText } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import type { Input } from "../SealedHandoff.schema";

type Case = { name: InputName; themeName: string };

function _getOpacity({ lines }: Readonly<DrawnText>): number {
  return Math.max(
    0,
    ...lines.map(({ opacity }) => {
      return opacity;
    }),
  );
}

/** The words that show on a frame, each with how much it shows. */
function _getWords(
  frame: Readonly<HandoffFrame>,
): Array<{ label: string; opacity: number }> {
  return getTexts(frame).map((text) => {
    return { label: text.label, opacity: _getOpacity(text) };
  });
}

function _getAddress(name: InputName): string[] {
  const { address, showExteriorReference } = INPUTS[name];
  return [
    address.sender,
    address.recipient,
    ...(showExteriorReference ? [address.reference] : []),
  ];
}

/** The title and everything else that has to show, and nothing but that. */
function _assertSays({
  name,
  themeName,
  at,
  title,
  hasAddress,
  hasBrief,
}: Readonly<
  Case & {
    at: number;
    title: "contents" | "covered" | "received" | "opened";
    hasAddress: boolean;
    hasBrief: boolean;
  }
>): void {
  const { copy, brief } = INPUTS[name];
  const expected = [
    ...(hasBrief
      ? brief.map(({ line }) => {
          return line;
        })
      : []),
    ...(hasAddress ? _getAddress(name) : []),
    copy[title],
    copy.example,
  ];
  const words = _getWords(
    readFrame({ frame: at, input: INPUTS[name], themeName }),
  );
  assert.deepEqual(
    words
      .map(({ label }) => {
        return label;
      })
      .sort(),
    expected.sort(),
    `${name} f${at}`,
  );
  words.forEach(({ label, opacity }) => {
    const least = at === 71 ? 0.1 : 1;
    assert.ok(opacity >= least, `${name} f${at}: ${label} at ${opacity}`);
  });
}

function _getLabelled(themeName: string): InputName[] {
  return getNames(themeName).filter((name) => {
    return INPUTS[name].showLabels;
  });
}

testUnderEveryTheme(
  "each title waits for the pose it names, and the address for the closing,",
  (themeName) => {
    _getLabelled(themeName).forEach((name) => {
      const base = { name, themeName, hasAddress: true, hasBrief: false };
      const isOpen = { hasAddress: false, hasBrief: true };
      _assertSays({ ...base, ...isOpen, at: 12, title: "contents" });
      _assertSays({ ...base, ...isOpen, at: 36, title: "contents" });
      _assertSays({ ...base, hasAddress: false, at: 70, title: "covered" });
      _assertSays({ ...base, at: 71, title: "covered" });
      [81, 90].forEach((at) => {
        _assertSays({ ...base, at, title: "covered" });
      });
      [109, 110, 124].forEach((at) => {
        _assertSays({ ...base, at, title: "received" });
      });
      [141, 167].forEach((at) => {
        const isRecipient = INPUTS[name].revealRule === "recipient";
        _assertSays({
          ...base,
          ...(isRecipient ? isOpen : {}),
          at,
          title: isRecipient ? "opened" : "received",
        });
      });
    });
  },
);

/** Whether a flap covers any part of a box on the envelope. */
function _isUnderFlap({
  box,
  tips: { lower, side, top },
}: Readonly<{ box: Box; tips: HandoffFrame["tips"] }>): boolean {
  // Each flap is widest on its own edge, and reaches furthest at its tip.
  const [x, y] = [
    Math.min(box.right, Math.max(box.left, 268)),
    Math.min(box.bottom, Math.max(box.top, 133)),
  ];
  const [alongX, alongY] = [
    1 - Math.abs(x / 268 - 1),
    1 - Math.abs(y / 133 - 1),
  ];
  return (
    box.left < side * alongY ||
    box.right > 536 - side * alongY ||
    box.top < top * alongX ||
    box.bottom > 266 - (266 - lower) * alongX
  );
}

/** Whether every letter of the brief is out from under the flaps. */
function _isBriefReadable({
  frame,
  input,
}: Readonly<{ frame: HandoffFrame; input: Input }>): boolean {
  const { x, y } = frame.offset;
  return getBriefTexts({ frame, input }).every((text) => {
    const { left, top, right, bottom } = getLetterBoxFromDrawnText(text);
    const box = {
      left: left - x,
      right: right - x,
      top: top - y,
      bottom: bottom - y,
    };
    return !_isUnderFlap({ box, tips: frame.tips });
  });
}

testUnderEveryTheme(
  "the title says opened once every line can be read",
  (themeName) => {
    (["default", "one line", "dense"] as const).forEach((name) => {
      const input = INPUTS[name];
      // No title may repeat another one, or it could not be told which it is.
      const copy = { ...input.copy, received: "Received", opened: "Opened" };
      const states = Array.from({ length: 18 }, (_, index) => {
        const at = 124 + index;
        const frame = readFrame({
          frame: at,
          input: { ...input, copy },
          themeName,
        });
        return {
          at,
          isReadable: _isBriefReadable({ frame, input }),
          isOpened: frame.markup.includes('aria-label="Opened"'),
          isReceived: frame.markup.includes('aria-label="Received"'),
        };
      });
      const place = `${name}: ${JSON.stringify(states)}`;
      const [readableAt, openedAt] = (["isReadable", "isOpened"] as const).map(
        (key) => {
          return states.find((state) => {
            return state[key];
          })?.at;
        },
      );
      assert.ok(readableAt !== undefined && readableAt > 125, place);
      assert.ok(readableAt <= 141, `${place}: late`);
      assert.equal(openedAt, readableAt, place);
      states.forEach(({ at, isOpened, isReceived }) => {
        assert.equal(isOpened, at >= openedAt!, place);
        assert.equal(isReceived, at < openedAt!, place);
      });
    });
  },
);

/** The title never runs ahead of what the envelope does. */
function _assertTitlesFollow({ name, themeName }: Readonly<Case>): void {
  const input = INPUTS[name];
  const { copy } = input;
  const landed = readFrame({ frame: 150, input, themeName });
  [60, 65, 69, 100, 105, 107, 108, 126, 133, 139, 140].forEach((at) => {
    const frame = readFrame({ frame: at, input, themeName });
    const title = (["contents", "covered", "received", "opened"] as const).find(
      (state) => {
        return frame.markup.includes(`aria-label="${copy[state]}"`);
      },
    );
    const isLanded = frame.offset.x === landed.offset.x;
    assert.equal(isLanded, at >= 109, `${name} f${at}: landed`);
    const isClosed =
      at >= 70 && (at <= 124 || input.revealRule === "remain-sealed");
    assert.equal(frame.isBriefHidden, isClosed, `${name} f${at}: closed`);
    const expected =
      at < 70
        ? "contents"
        : at < 109
          ? "covered"
          : _isBriefReadable({ frame, input })
            ? "opened"
            : "received";
    assert.equal(title, expected, `${name} f${at}`);
  });
}

testUnderEveryTheme(
  "no title runs ahead of closing, landing or opening",
  (themeName) => {
    _getLabelled(themeName)
      .filter((name) => {
        return ["default", "changed"].includes(name);
      })
      .forEach((name) => {
        _assertTitlesFollow({ name, themeName });
      });
  },
);

/** Lines keep apart and on the paper, address labels on the envelope. */
function _assertKeepsApart({
  name,
  themeName,
  at,
}: Readonly<Case & { at: number }>): void {
  const input = INPUTS[name];
  const frame = readFrame({ frame: at, input, themeName });
  const texts = getTexts(frame);
  texts.forEach((text, index) => {
    texts.slice(index + 1).forEach((other) => {
      assert.ok(
        !isOverlapping(text, other),
        `${name} f${at}: ${text.label} and ${other.label}`,
      );
    });
  });
  const { x, y } = frame.offset;
  const outside = [input.copy.contents, input.copy.received, input.copy.opened];
  const inside = texts.filter(({ label }) => {
    return ![...outside, input.copy.covered, input.copy.example].includes(
      label,
    );
  });
  const top = at < 40 ? y - 54 : y;
  const sheet = { left: x + 24, top, right: x + 512, bottom: top + 266 };
  inside.forEach((text) => {
    assert.ok(isInside(text, sheet), `${name} f${at}: ${text.label}`);
  });
}

testUnderEveryTheme(
  "no two texts touch, and lines and labels keep inside",
  (themeName) => {
    _getLabelled(themeName).forEach((name) => {
      [24, 100, 150].forEach((at) => {
        _assertKeepsApart({ name, themeName, at });
      });
    });
  },
);

testUnderEveryTheme(
  "no seam of a flap runs under an address, whatever its plate lets through",
  (themeName) => {
    _getLabelled(themeName).forEach((name) => {
      const input = INPUTS[name];
      [71, 75, 81, 95, 109, 124].forEach((at) => {
        const frame = readFrame({ frame: at, input, themeName });
        const cutouts = getCutouts(frame);
        const words = _getAddress(name);
        const texts = getTexts(frame).filter(({ label }) => {
          return words.includes(label);
        });
        assert.ok(texts.length >= words.length, `${name} f${at}: no address`);
        texts.forEach((text) => {
          const place = `${name} f${at}: ${text.label}`;
          const cutout = cutouts.find(({ box }) => {
            return isInside(text, box);
          });
          assert.ok(cutout, `${place}: a seam may show`);
          // The seams leave as the address comes, so neither jumps.
          const off = Math.abs(cutout.opacity - _getOpacity(text));
          assert.ok(off < 1e-6, `${place}: ${off}`);
        });
      });
    });
    const input = INPUTS["without labels"];
    const plain = readFrame({ frame: 95, input, themeName });
    assert.deepEqual(getCutouts(plain), [], "seams go without an address");
  },
);

testUnderEveryTheme(
  "leaving the reference out takes nothing else away",
  (themeName) => {
    const read = (showExteriorReference: boolean) => {
      const input = { ...INPUTS.changed, showExteriorReference };
      return getTexts(readFrame({ frame: 95, input, themeName })).map(
        ({ label, left, top, right, bottom }) => {
          return { label, left, top, right, bottom };
        },
      );
    };
    const { reference } = INPUTS.changed.address;
    const all = read(true);
    assert.ok(all.some(propEq("label", reference)));
    assert.deepEqual(
      read(false),
      all.filter(({ label }) => {
        return label !== reference;
      }),
    );
  },
);
