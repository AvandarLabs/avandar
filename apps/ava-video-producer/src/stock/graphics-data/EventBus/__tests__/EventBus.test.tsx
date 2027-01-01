import assert from "node:assert/strict";
import test from "node:test";
import { getReactErrors } from "../../../../../tests/helpers/getReactErrors/getReactErrors";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { makeStockElement } from "../../DataPipeline/__tests__/stockDrawing";
import { BUS_INPUTS, makeBusInput, readBus } from "./busDrawing";

const WINDOWS = [
  { producer: "0", from: 40, to: 63 },
  { producer: "1", from: 97, to: 116 },
  { producer: "2", from: 117, to: 136 },
];

function _getTravelers(frame: number): Array<string | null> {
  return readBus({ frame })
    .all("[data-bus-ingress]")
    .map((mark) => {
      return mark.getAttribute("data-bus-ingress");
    });
}

test("each producer sends one event, which ends against the bus", () => {
  WINDOWS.forEach(({ producer, from, to }) => {
    assert.ok(!_getTravelers(from - 0.25).includes(producer), `f${from}`);
    assert.deepEqual(_getTravelers(from), [producer]);
    assert.deepEqual(_getTravelers((from + to) / 2), [producer]);
    assert.ok(!_getTravelers(to + 1).includes(producer), `f${to + 1}`);
    const landed = readBus({ frame: to });
    const dot = landed.all("[data-bus-ingress] circle").at(-1)!;
    assert.equal(landed.opacity(dot), 1);
    const capsule = landed.ink(landed.all("[data-bus-capsule]")[0])!;
    assert.ok(Math.abs(landed.ink(dot)!.bottom - capsule.top) < 0.001);
    const before = readBus({ frame: to - 0.25 });
    const falling = before.all("[data-bus-ingress] circle").at(-1)!;
    assert.ok(before.ink(falling)!.bottom < capsule.top);
  });
});

test("between events the picture is the bare topology, still", () => {
  BUS_INPUTS.forEach(([name, input]) => {
    const rest = readBus({ frame: 39, input }).markup;
    [39.75, 64, 70.5, 76.75, 96, 96.75, 137, 139.5, 150, 165].forEach(
      (frame) => {
        assert.equal(
          readBus({ frame, input }).markup,
          rest,
          `${name} ${frame}`,
        );
      },
    );
  });
});

test("without packets nothing travels and nothing answers", () => {
  BUS_INPUTS.forEach(([name, input]) => {
    const rest = readBus({ frame: 39, input }).markup;
    [40, 55, 63, 77, 84, 96, 110, 130, 136, 150].forEach((frame) => {
      const quiet = { ...input, showPackets: false };
      // The same ports, marks and labels as with packets.
      assert.equal(
        readBus({ frame, input: quiet }).markup,
        rest,
        `${name} f${frame}`,
      );
    });
  });
});

test("unused producer windows stay quiet", () => {
  const input = makeBusInput({ numProducers: 1, numSubscribers: 2 });
  const rest = readBus({ frame: 39, input }).markup;
  assert.notEqual(readBus({ frame: 50, input }).markup, rest);
  [97, 106, 116, 117, 128, 136].forEach((frame) => {
    assert.equal(readBus({ frame, input }).markup, rest, `f${frame}`);
  });
});

test("the outward marks answer in place, all at once and away from events", () => {
  const getMarks = (frame: number) => {
    const drawing = readBus({ frame });
    return {
      drawing,
      out: drawing.all('[data-bus-direction="out"]').map(drawing.opacity),
      into: drawing.all('[data-bus-direction="in"]').map(drawing.opacity),
      paths: drawing.all("path").map((path) => {
        return path.getAttribute("d");
      }),
    };
  };
  const rest = getMarks(76.75);
  assert.equal(new Set(rest.out).size, 1);
  assert.ok(rest.out[0] >= 0.5);
  [77, 80, 84, 88, 92, 95].forEach((frame) => {
    const marks = getMarks(frame);
    assert.ok(marks.out[0] > rest.out[0], `f${frame}: answers`);
    assert.equal(new Set(marks.out).size, 1, `f${frame}: together`);
    assert.deepEqual(marks.into, rest.into, `f${frame}: inward marks`);
    assert.deepEqual(marks.paths, rest.paths, `f${frame}: in place`);
    assert.equal(marks.drawing.all("[data-bus-ingress]").length, 0);
  });
  assert.equal(getMarks(84).out[0], 1);
  assert.deepEqual(getMarks(96).out, rest.out);
});

test("endpoints that share a name stay apart", () => {
  const input = {
    ...makeBusInput({ numProducers: 3, numSubscribers: 3 }),
    producers: ["Sync", "Sync", "Sync"],
    subscribers: ["Sync", "Sync", "Sync"],
  };
  const errors = getReactErrors(() => {
    assert.equal(
      readBus({ frame: 150, input }).all("[data-bus-endpoint]").length,
      6,
    );
  });
  assert.deepEqual(errors, []);
});

test("seeking one mounted bus draws what a fresh one draws", async (context) => {
  const tree = mountInDom(context);
  const frames = [0, 14, 25, 39, 50, 63, 64, 80, 100, 120, 137, 179];
  const shuffled = [120, 0, 80, 179, 39, 63, 14, 137, 50, 100, 25, 64];
  for (const frame of [...frames, ...[...frames].reverse(), ...shuffled]) {
    const element = makeStockElement({
      request: { preset: "event-bus" },
      frame,
    });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }
});
