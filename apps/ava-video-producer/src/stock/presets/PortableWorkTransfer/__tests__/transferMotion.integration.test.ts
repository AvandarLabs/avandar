/** What the copies, the folio and the owner's hand do, and when. */
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import {
  drawTransfer,
  getBoxGap,
  getQuarterFrames,
  getTransferFrameFromMarkup,
  INPUTS,
  isInside,
  type InputName,
  type TransferFrame,
} from "./transferStage";

const ACCEPTED: InputName[] = ["default", "one", "dense", "dense-tabs-off"];
const AWAITING: InputName[] = ["awaiting", "dense-awaiting"];
const EVERY: InputName[] = [...ACCEPTED, ...AWAITING];

function _getFrame({
  name,
  frame,
}: Readonly<{ name: InputName; frame: number }>): TransferFrame {
  return getTransferFrameFromMarkup(
    drawTransfer({ frame, input: INPUTS[name] }),
  );
}

/** The copies the hand holds over some frames, each run of frames once. */
function _getContactRuns(frames: readonly TransferFrame[]): string[] {
  return frames
    .map(({ hand }) => {
      return hand.contactId;
    })
    .filter((id, index, ids) => {
      return id !== undefined && id !== ids[index - 1];
    }) as string[];
}

EVERY.forEach((name) => {
  test(`${name}: a packing copy shows only inside the folio opening`, () => {
    getQuarterFrames({ from: 32, to: 84 }).forEach((frame) => {
      const { copies, folio } = _getFrame({ name, frame });
      copies.forEach(({ id, ink }) => {
        assert.ok(
          !ink || isInside({ inner: ink, outer: folio }),
          `copy ${id} at f${frame}: ${JSON.stringify(ink)}`,
        );
      });
    });
  });
});

EVERY.forEach((name) => {
  test(`${name}: every copy is loaded at f75 and the cover starts after it`, () => {
    const loaded = _getFrame({ name, frame: 75 });
    loaded.copies.forEach(({ id, card, ink }) => {
      assert.ok(ink, `copy ${id} is not in the folio`);
      assert.equal(card.left, loaded.folio.left + 12, `copy ${id}`);
    });
    assert.equal(_getFrame({ name, frame: 76 }).cover, undefined);
    assert.ok(_getFrame({ name, frame: 77 }).cover);
  });
});

EVERY.forEach((name) => {
  test(`${name}: the hand packs each copy once, in order, by its top edge`, () => {
    const frames = getQuarterFrames({ from: 31, to: 84 }).map((frame) => {
      return _getFrame({ name, frame });
    });
    assert.deepEqual(
      _getContactRuns(frames),
      INPUTS[name].artifacts.map(prop("id")),
    );
    frames.forEach(({ hand, copies }) => {
      const held = copies.find(({ id }) => {
        return id === hand.contactId;
      });
      assert.ok(!held || hand.y === held.card.top);
      assert.ok(!held || hand.x === held.card.left + 120);
    });
  });
});

EVERY.forEach((name) => {
  test(`${name}: the hand still holds each copy on the frame it lands`, () => {
    const isAccepted = ACCEPTED.includes(name);
    const steps = [
      { from: 32, to: 84, restsAt: 312 },
      ...(isAccepted ? [{ from: 124, to: 147, restsAt: 684 }] : []),
    ];
    steps.forEach(({ from, to, restsAt }) => {
      const frames = getQuarterFrames({ from, to }).map((frame) => {
        return _getFrame({ name, frame });
      });
      INPUTS[name].artifacts.forEach(({ id }, copyIndex) => {
        const landing = frames.findIndex(({ copies }) => {
          return copies[copyIndex].card.left === restsAt;
        });
        const label = `copy ${id} at f${from + landing / 4}`;
        assert.equal(frames[landing].hand.contactId, id, label);
        assert.notEqual(frames[landing + 1].hand.contactId, id, label);
      });
    });
  });
});

EVERY.forEach((name) => {
  test(`${name}: the folio travels closed, one way, f85 to f108`, () => {
    const start = _getFrame({ name, frame: 84 });
    assert.deepEqual(start.cover, start.folio);
    assert.equal(
      _getFrame({ name, frame: 85 }).folio.left,
      start.folio.left,
      "still at rest on f85",
    );
    const travel = getQuarterFrames({ from: 85, to: 108 }).map((frame) => {
      return _getFrame({ name, frame });
    });
    travel.slice(1).forEach((current, index) => {
      assert.ok(current.folio.left > travel[index].folio.left);
      assert.deepEqual(current.cover, current.folio);
      current.copies.forEach(({ card }) => {
        assert.equal(card.left, current.folio.left + 12);
      });
      const middle = (current.folio.left + current.folio.right) / 2;
      assert.ok(Math.abs(current.hand.x - middle) < 1e-9);
    });
    assert.deepEqual(
      _getFrame({ name, frame: 113 }).folio,
      travel[travel.length - 1].folio,
    );
  });
});

EVERY.forEach((name) => {
  test(`${name}: the folio starts outside Tool B and is inside it at f113`, () => {
    const start = _getFrame({ name, frame: 0 });
    const arrived = _getFrame({ name, frame: 113 });
    assert.ok(start.folio.right < start.destinationBench.left);
    assert.ok(start.folio.left > start.sourceBench.right);
    assert.ok(arrived.folio.left >= arrived.destinationBench.left);
    assert.ok(arrived.folio.right <= arrived.destinationBench.right);
  });
});

EVERY.forEach((name) => {
  test(`${name}: the originals never move`, () => {
    const { originals } = _getFrame({ name, frame: 0 });
    getQuarterFrames({ from: 0, to: 179 })
      .filter(Number.isInteger)
      .forEach((frame) => {
        assert.deepEqual(_getFrame({ name, frame }).originals, originals);
      });
  });
});

ACCEPTED.forEach((name) => {
  test(`${name}: the accepted folio opens f114 to f123, then unloads`, () => {
    assert.ok(_getFrame({ name, frame: 114 }).cover);
    assert.equal(_getFrame({ name, frame: 123 }).cover, undefined);
    const waiting = _getFrame({ name, frame: 124 });
    waiting.copies.forEach(({ card }) => {
      assert.equal(card.left, waiting.folio.left + 12);
    });
  });
});

ACCEPTED.forEach((name) => {
  test(`${name}: copies unload one way, wholly inside Tool B`, () => {
    const frames = getQuarterFrames({ from: 115, to: 147 }).map((frame) => {
      return _getFrame({ name, frame });
    });
    frames.forEach(({ copies, destinationBench }, index) => {
      copies.forEach(({ id, ink, card }, copyIndex) => {
        assert.ok(ink, `copy ${id} is hidden`);
        assert.ok(ink.left >= destinationBench.left, `copy ${id} left`);
        assert.ok(ink.right <= destinationBench.right, `copy ${id} right`);
        assert.ok(
          index === 0 ||
            card.left >= frames[index - 1].copies[copyIndex].card.left,
          `copy ${id} runs back`,
        );
      });
    });
    assert.deepEqual(
      _getContactRuns(frames),
      INPUTS[name].artifacts.map(prop("id")),
    );
  });
});

ACCEPTED.forEach((name) => {
  test(`${name}: one copy of each work rests in the Tool B stack from f144`, () => {
    [144, 147, 150, 167].forEach((frame) => {
      const { copies, folio, destinationBench } = _getFrame({ name, frame });
      assert.deepEqual(
        copies.map(prop("id")),
        INPUTS[name].artifacts.map(prop("id")),
      );
      copies.forEach(({ id, card }, index) => {
        assert.ok(getBoxGap(card, folio) >= 12, `copy ${id} and the folio`);
        assert.ok(card.right <= destinationBench.right);
        assert.ok(card.bottom < destinationBench.top);
        copies.slice(index + 1).forEach((other) => {
          assert.ok(getBoxGap(card, other.card) > 0);
        });
      });
    });
  });
});

ACCEPTED.forEach((name) => {
  test(`${name}: the received caption lands over the stack at f145`, () => {
    const { received, portable } = INPUTS[name].labels;
    const label = (text: string) => {
      return `aria-label="${text}"`;
    };
    const before = drawTransfer({ frame: 144, input: INPUTS[name] });
    const after = drawTransfer({ frame: 145, input: INPUTS[name] });
    const stackLeft = getTransferFrameFromMarkup(after).copies[0].card.left;
    // Dense repeats one text in every caption, so the place tells them apart.
    const atStack = (text: string) => {
      return new RegExp(`${label(text)} x="${stackLeft}" y="(?!40")`);
    };
    assert.match(before, new RegExp(label(portable)));
    assert.doesNotMatch(before, atStack(received));
    assert.match(after, atStack(received));
  });
});

AWAITING.forEach((name) => {
  test(`${name}: the pending folio stays closed with nothing exposed`, () => {
    getQuarterFrames({ from: 84, to: 179 }).forEach((frame) => {
      const { cover, folio, copies } = _getFrame({ name, frame });
      assert.deepEqual(cover, folio, `f${frame}`);
      copies.forEach(({ id, ink }) => {
        assert.equal(ink, undefined, `copy ${id} at f${frame}`);
      });
    });
  });
});

test("the pending caption replaces the portable one at f114", () => {
  const at = (frame: number) => {
    return drawTransfer({ frame, input: INPUTS.awaiting });
  };
  assert.match(at(113), /aria-label="Portable work"/);
  assert.doesNotMatch(at(113), /aria-label="Awaiting opening"/);
  assert.match(at(114), /aria-label="Awaiting opening"/);
  assert.doesNotMatch(at(179), /aria-label="(Portable work|Opened)/);
});

test("each cover entry carries its work's ID only when the tabs are on", () => {
  const getCoverIds = (name: InputName) => {
    const markup = drawTransfer({ frame: 113, input: INPUTS[name] });
    const cover = markup.slice(markup.indexOf("data-folio-cover="));
    return INPUTS[name].artifacts.map(prop("id")).filter((id) => {
      return cover.includes(`aria-label="${id}"`);
    });
  };
  assert.deepEqual(getCoverIds("default"), ["a", "b"]);
  assert.equal(getCoverIds("dense").length, 4);
  assert.deepEqual(getCoverIds("dense-tabs-off"), []);
});
