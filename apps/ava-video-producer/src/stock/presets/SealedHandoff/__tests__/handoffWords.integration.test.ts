/** What the titles, the address and the brief say, and when. */
import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import {
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  getCutouts,
  getNames,
  getTexts,
  INPUTS,
  readFrame,
  testUnderEveryTheme,
  type HandoffFrame,
  type InputName,
} from "./handoffStage";
import { isBriefReadable } from "./isBriefReadable";
import type { DrawnText } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";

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
          : isBriefReadable({ frame, input, themeName })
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

test("the address fades in at the theme's tempo, and is whole at departure", () => {
  const [slow, usual, fast] = ["slow-tempo", "classic", "fast-tempo"].map(
    (themeName) => {
      return Array.from({ length: 11 }, (_, index) => {
        const frame = readFrame({
          frame: 71 + index,
          input: INPUTS.default,
          themeName,
        });
        const sender = getTexts(frame).find(
          propEq("label", INPUTS.default.address.sender),
        );
        assert.ok(sender, `${themeName} f${71 + index}: no address`);
        return _getOpacity(sender);
      });
    },
  );
  assert.ok(slow[4] < usual[4], `f75: ${slow[4]} is not behind ${usual[4]}`);
  assert.ok(usual[4] < fast[4], `f75: ${usual[4]} is not behind ${fast[4]}`);
  [slow, usual, fast].forEach((fade) => {
    assert.ok(fade[10] > 0.999, `f81: ${fade[10]}`);
  });
});
