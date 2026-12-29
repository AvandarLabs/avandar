import assert from "node:assert/strict";
import test from "node:test";
import {
  drawFrame,
  drawFrames,
  getFrameRange,
  readPlan,
} from "../../TiltedWindowScene/__tests__/windowFilm.fixtures";
import {
  getArrivals,
  getGraphMarkup,
  getLabels,
  getLines,
  getPackets,
} from "./graphPicture.fixtures";
import { makeGraphPlan, mapEdges } from "./ringedGraphPlans.fixtures";
import type { Storyboard } from "../../../storyboard/schema/schema";
import type { GraphEdge } from "../../scenes.types";
import { prop } from "@avandar/utils";

/** The study with the packets of its first edge only. */
function _makePlan(packets: GraphEdge["packets"]): Storyboard {
  return makeGraphPlan(
    mapEdges(({ id }) => {
      return { packets: id === "rows-a" ? packets : undefined };
    }),
  );
}

function _getKeys(root: Element): Array<string | undefined> {
  return getPackets(root).map(prop("key"));
}

test("a packet of one frame is seen between its frames and arrives on the next", () => {
  const plan = _makePlan([{ atFrame: 60, durationInFrames: 1 }]);
  const drawn = drawFrames({ plan, frames: [60, 60.5, 61] });
  assert.deepEqual(_getKeys(drawn.get(60)!), []);
  assert.deepEqual(_getKeys(drawn.get(60.5)!), ["rows-a-0"]);
  assert.deepEqual(_getKeys(drawn.get(61)!), []);
  assert.deepEqual([...getArrivals(drawn.get(61)!).keys()], ["rows-a-0"]);
});

test("two equal packets of one line each keep their own arrival", () => {
  const packet = { atFrame: 60, durationInFrames: 20 };
  const plan = _makePlan([packet, packet]);
  const drawn = drawFrames({ plan, frames: [70, 80] });
  const keys = ["rows-a-0", "rows-a-1"];
  assert.deepEqual(_getKeys(drawn.get(70)!), keys);
  assert.deepEqual([...getArrivals(drawn.get(80)!).keys()], keys);
});

test("a packet that arrives on the last frame is shown to arrive there", () => {
  const plan = _makePlan([{ atFrame: 180, durationInFrames: 29 }]);
  const drawn = drawFrames({ plan, frames: [208, 209] });
  assert.equal(getArrivals(drawn.get(208)!).size, 0);
  assert.equal(getArrivals(drawn.get(209)!).get("rows-a-0")?.opacity, 1);
});

test("a graph without packets draws its cards, lines and label and no arrival", () => {
  const plan = _makePlan(undefined);
  drawFrames({ plan, frames: [0, 47, 120, 209] }).forEach((root) => {
    assert.equal(getArrivals(root).size, 0);
    assert.equal(getPackets(root).length, 0);
    assert.doesNotMatch(root.innerHTML, /NaN|Infinity/);
  });
  assert.equal(getLines(drawFrame({ plan, frame: 120 })).length, 4);
});

test("a packet that sets out before the cards arrive draws nothing broken", () => {
  [0, 5, 10, 11, 12].forEach((atFrame) => {
    const plan = _makePlan([{ atFrame, durationInFrames: 20 }]);
    const frames = getFrameRange({ from: 0, to: 40 });
    drawFrames({ plan, frames }).forEach((root, frame) => {
      assert.doesNotMatch(root.innerHTML, /NaN|Infinity/, `f${frame}`);
    });
  });
});

test("a graph that does not ask for ringed packets keeps its plain dots and labels", () => {
  const omitted = readPlan({
    path: "vocabulary/graph-packets",
    change: (raw) => {
      delete raw.shots[0].props.packetStyle;
      return raw;
    },
  });
  const dots = makeGraphPlan(() => {
    return { packetStyle: "dot" };
  });
  const frames = [30, 60, 90, 103, 150, 166, 209];
  const drawn = [omitted, dots].map((plan) => {
    return drawFrames({ plan, frames });
  });
  frames.forEach((frame) => {
    const [first, second] = drawn.map((pictures) => {
      return getGraphMarkup(pictures.get(frame)!);
    });
    assert.ok(first === second, `f${frame}`);
    assert.doesNotMatch(first, /data-graph-/);
  });
  const root = drawn[0].get(150)!;
  const [circle] = root.querySelectorAll("svg circle");
  assert.equal(circle.getAttribute("r"), "6");
  const [, , , { start }] = getLines(root);
  const label = root.querySelector("svg text")!.parentElement!;
  assert.match(label.getAttribute("transform")!, new RegExp(`, ${start.y}\\)`));
});

test("a packet style the scene does not know is refused", () => {
  assert.throws(() => {
    return makeGraphPlan(() => {
      return { packetStyle: "striped" as never };
    });
  }, /packetStyle/);
});
