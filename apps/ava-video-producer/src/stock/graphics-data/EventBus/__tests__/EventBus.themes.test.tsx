import assert from "node:assert/strict";
import test from "node:test";
import { THEME_ROWS } from "../../DataPipeline/__tests__/stockDrawing";
import { BUS_INPUTS, makeBusInput, readBus } from "./busDrawing";

/** Hand-drawn cards wander, so only smooth themes have an exact edge. */
const SMOOTH_ROWS = THEME_ROWS.filter((extreme) => {
  return !/\d C/u.test(
    readBus({ frame: 150, extreme })
      .all("[data-bus-stem] path")[0]
      ?.getAttribute("d") ?? "",
  );
});

test("the canvas is bare until f12 and every connection stands by f39", () => {
  THEME_ROWS.forEach((extreme) => {
    const early = readBus({ frame: 11.75, extreme });
    early.all("text, path, rect").forEach((part) => {
      if (part.getAttribute("width") !== "960") {
        assert.equal(early.opacity(part), 0, `${extreme.name}: f11.75`);
      }
    });
    const ready = readBus({ frame: 39, extreme });
    assert.doesNotMatch(ready.markup, /NaN|Infinity/u, extreme.name);
    assert.equal(
      ready.markup,
      readBus({ frame: 137, extreme }).markup,
      `${extreme.name}: f39`,
    );
    ready.all("text, [data-bus-stem]").forEach((part) => {
      assert.equal(ready.opacity(part), 1, extreme.name);
    });
  });
});

test("every stem joins its card to the bus, in rows centered by count", () => {
  assert.ok(SMOOTH_ROWS.length >= 10);
  SMOOTH_ROWS.forEach((extreme) => {
    BUS_INPUTS.forEach(([name, input]) => {
      const label = `${extreme.name}: ${name}`;
      const drawing = readBus({ frame: 150, input, extreme });
      const capsule = drawing.ink(drawing.all("[data-bus-capsule]")[0])!;
      (["producers", "subscribers"] as const).forEach((side) => {
        const centers = input[side].map((_, index) => {
          const card = drawing.ink(
            drawing.all(`[data-bus-endpoint="${side}.${index}"] rect`)[0],
          )!;
          const [line, ...chevrons] = drawing.all(
            `[data-bus-stem="${side}.${index}"] path`,
          );
          const stem = drawing.ink(line)!;
          const isInward = side === "producers";
          const gaps = isInward
            ? [stem.top - card.bottom, capsule.top - stem.bottom]
            : [stem.top - capsule.bottom, card.top - stem.bottom];
          gaps.forEach((gap) => {
            assert.ok(Math.abs(gap) < 1, `${label} ${side}.${index}: ${gap}`);
          });
          assert.equal(chevrons.length, isInward ? 1 : 2);
          chevrons.forEach((chevron) => {
            const mark = drawing.ink(chevron)!;
            assert.ok(mark.top - stem.top > 4, `${label}: chevron top`);
            assert.ok(stem.bottom - mark.bottom > 4, `${label}: chevron end`);
          });
          return (card.left + card.right) / 2;
        });
        const middle = (centers[0] + centers.at(-1)!) / 2;
        assert.ok(Math.abs(middle - 480) < 0.001, `${label} ${side}`);
      });
    });
  });
});

test("an event falls without a pause or a step back under any theme", () => {
  const input = makeBusInput({ numProducers: 1, numSubscribers: 1 });
  THEME_ROWS.forEach((extreme) => {
    const ys = [40, 40.5, 44, 48, 52, 56, 60, 62, 62.5, 63, 63.75].map(
      (frame) => {
        const drawing = readBus({ frame, input, extreme });
        const dot = drawing.all("[data-bus-ingress] circle").at(-1);
        assert.ok(dot, `${extreme.name}: f${frame}`);
        assert.equal(drawing.opacity(dot), 1, `${extreme.name}: f${frame}`);
        return Number(dot.getAttribute("cy"));
      },
    );
    const falls = ys.slice(1).map((y, index) => {
      return y - ys[index];
    });
    assert.equal(falls.at(-1), 0, `${extreme.name}: rests`);
    falls.slice(0, -1).forEach((fall) => {
      assert.ok(fall >= 0, `${extreme.name}: ${fall}`);
    });
    assert.ok(falls.at(-2)! > 0, `${extreme.name}: lands on contact`);
  });
});
