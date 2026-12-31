/** Reasons, then their rail, the connective and the conclusion, every theme. */
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import {
  draw,
  getWord,
  getWords,
  INPUTS,
  makeElement,
  readFrame,
  themeNames,
  type ArgumentFrame,
  type InputName,
} from "./argumentStage";

const READ = new Map<string, ArgumentFrame>();
const { requires: REQUIRES } = INPUTS;

function _read({
  frame,
  themeName,
  name = "requires",
}: Readonly<{
  frame: number;
  themeName: string;
  name?: InputName;
}>): ArgumentFrame {
  const key = `${name} ${themeName} ${frame}`;
  const read =
    READ.get(key) ?? readFrame({ frame, themeName, input: INPUTS[name] });
  READ.set(key, read);
  return read;
}

/** Whole frames of a step, and quarter frames around its ends. */
function _getStepFrames({
  from,
  to,
}: Readonly<{ from: number; to: number }>): number[] {
  const whole = Array.from({ length: to - from + 1 }, (_, index) => {
    return from + index;
  });
  return [...whole, from + 0.25, from + 0.5, to - 0.5, to - 0.25].sort(
    (first, second) => {
      return first - second;
    },
  );
}

function _getOpacity({
  label,
  ...options
}: Readonly<{ frame: number; themeName: string; label: string }>): number {
  return getWord(_read(options), label)?.opacity ?? 0;
}

themeNames.forEach((themeName) => {
  test(`the reasons are read before anything joins them under ${themeName}`, () => {
    const labels = REQUIRES.premises.map(prop("text"));
    assert.deepEqual(getWords(_read({ frame: 11.75, themeName })), []);
    assert.ok(_getOpacity({ frame: 12, themeName, label: labels[0] }) >= 0.3);
    [36, 45, 45.75].forEach((frame) => {
      const read = _read({ frame, themeName });
      [...labels, REQUIRES.premiseHeading].forEach((label) => {
        assert.equal(_getOpacity({ frame, themeName, label }), 1, label);
      });
      assert.equal(read.cards.length, 3);
      assert.equal(read.rail, undefined, `f${frame}`);
      assert.deepEqual(read.posts, []);
    });
  });
});

themeNames.forEach((themeName) => {
  test(`one rail grows over all cards and is joined on f84 under ${themeName}`, () => {
    const rails = _getStepFrames({ from: 46, to: 84 }).map((frame) => {
      const { rail, markup } = _read({ frame, themeName });
      assert.ok(rail, `f${frame}`);
      assert.equal(markup.match(/data-bridge-deck=/g)?.length, 1);
      return rail;
    });
    assert.ok(rails[0].right - rails[0].left >= 4);
    rails.slice(1).forEach((rail, index) => {
      assert.ok(rail.left <= rails[index].left);
      assert.ok(rail.right >= rails[index].right);
    });
    const { rail, cards } = _read({ frame: 84, themeName });
    const last = rails[rails.length - 2];
    assert.ok(rail && last.right < rail.right - 0.01);
    assert.ok(Math.abs(rail.left - cards[0].left) <= 3);
    assert.ok(Math.abs(rail.right - cards[2].right) <= 3);
    assert.deepEqual(_read({ frame: 149, themeName }).rail, rail);
  });
});

themeNames.forEach((themeName) => {
  test(`no connective or conclusion shows before its frame under ${themeName}`, () => {
    const { connectorText, conclusion } = REQUIRES;
    [12, 46, 60, 70, 84, 84.75].forEach((frame) => {
      const { lowerStub, upperStub, brackets } = _read({ frame, themeName });
      assert.deepEqual(
        [lowerStub, upperStub, brackets],
        [undefined, undefined, undefined],
      );
    });
    [12, 46, 60, 70, 84, 90, 98, 98.75].forEach((frame) => {
      assert.equal(_getOpacity({ frame, themeName, label: connectorText }), 0);
    });
    [12, 60, 84, 99, 110, 110.75].forEach((frame) => {
      assert.equal(_getOpacity({ frame, themeName, label: conclusion }), 0);
      assert.equal(_read({ frame, themeName }).upperStub, undefined);
    });
    assert.ok(_read({ frame: 85, themeName }).lowerStub);
    assert.ok(
      _getOpacity({ frame: 99, themeName, label: connectorText }) >= 0.3,
    );
    assert.equal(
      _getOpacity({ frame: 110, themeName, label: connectorText }),
      1,
    );
    assert.ok(_getOpacity({ frame: 111, themeName, label: conclusion }) >= 0.3);
    assert.equal(_getOpacity({ frame: 130, themeName, label: conclusion }), 1);
  });
});

themeNames.forEach((themeName) => {
  test(`the stub reaches the connective on f98 under ${themeName}`, () => {
    const { lowerStub, rail } = _read({ frame: 98, themeName });
    const words = getWord(
      _read({ frame: 99, themeName }),
      REQUIRES.connectorText,
    );
    assert.ok(lowerStub && rail && words);
    assert.ok(lowerStub.top - words.bottom >= 1, "clear of the words");
    assert.ok(lowerStub.top - words.bottom <= 10, "close to the words");
    assert.ok(lowerStub.bottom >= rail.top && lowerStub.bottom <= rail.bottom);
    assert.ok(_read({ frame: 97, themeName }).lowerStub!.top > lowerStub.top);
    assert.deepEqual(_read({ frame: 149, themeName }).lowerStub, lowerStub);
  });
});

themeNames.forEach((themeName) => {
  test(`nothing changes from f130 to the loop fade under ${themeName}`, () => {
    const held = _read({ frame: 130, themeName }).markup;
    [131, 138, 144, 149, 150].forEach((frame) => {
      assert.equal(_read({ frame, themeName }).markup, held);
    });
  });
});

themeNames.forEach((themeName) => {
  test(`each relationship has its own marks under ${themeName}`, () => {
    const needed = _read({ frame: 149, themeName });
    assert.ok(needed.brackets && needed.rail);
    assert.equal(needed.posts.length, 3);
    const suggested = _read({ frame: 149, themeName, name: "changed" });
    assert.ok(suggested.rail && suggested.lowerStub && suggested.upperStub);
    assert.equal(suggested.brackets, undefined);
    assert.deepEqual(suggested.posts, []);
    const rail = suggested.markup.split('data-bridge-deck="true"')[1];
    assert.match(rail.split("</g>")[0], /stroke-dasharray="\d/);
    ["connector", "conclusion"].forEach((name) => {
      const stub = suggested.markup.split(`data-argument-stub="${name}"`)[1];
      assert.match(stub.split("</g>")[0], /stroke-dasharray="\d/);
    });
    assert.doesNotMatch(needed.markup, /stroke-dasharray/);
    const supported = _read({ frame: 149, themeName, name: "default" });
    assert.equal(supported.posts.length, 2);
    assert.equal(supported.brackets, undefined);
    [needed, suggested, supported].forEach(({ markup }) => {
      assert.doesNotMatch(markup, /marker-end|<polygon|data-premise-join/);
    });
  });
});

test("a suggestion has no posts even when they are asked for", () => {
  const input = { ...INPUTS.changed, showIndividualSupports: true };
  assert.deepEqual(readFrame({ frame: 149, input }).posts, []);
});

test("without posts only the rail joins the reasons", () => {
  const input = { ...REQUIRES, showIndividualSupports: false };
  const { posts, rail } = readFrame({ frame: 149, input });
  assert.deepEqual(posts, []);
  assert.ok(rail);
});

test("the theme's curve, tempo and stagger still govern the bridge", () => {
  const getRail = (themeName: string): number => {
    return _read({ frame: 62, themeName }).rail!.right;
  };
  const getLast = (themeName: string): number => {
    return _getOpacity({
      frame: 26,
      themeName,
      label: REQUIRES.premises[2].text,
    });
  };
  assert.notEqual(getRail("slow-start"), getRail("classic"));
  assert.notEqual(getLast("fast-tempo"), getLast("classic"));
  assert.notEqual(getLast("together-stagger"), getLast("classic"));
});

test("a mounted bridge seeks like a fresh one", async (context) => {
  const tree = mountInDom(context);
  for (const frame of [20, 130, 46, 99, 84, 111, 40, 150, 85, 60, 0]) {
    const element = makeElement({ frame, input: REQUIRES });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }
  assert.ok(draw({ frame: 0, input: REQUIRES }).length > 0);
});
