import assert from "node:assert/strict";
import test from "node:test";
import { Text } from "../../graphics-common/Text";
import {
  makeFitLabel,
  makeFitObstacle,
  renderUnderCollector,
} from "../__tests__/textFitTestHelpers";
import { createTextFitCollector } from "../createTextFitCollector/createTextFitCollector";
import { TextFitObstacle } from "../TextFitObstacle";
import { TextFitObstacles } from "../TextFitObstacles/TextFitObstacles";
import { TextFitTranslate } from "./TextFitTranslate";
import type { StockObstacleBox } from "../../primitives/getBoundsClearedOfObstacles";

test("translated obstacles clear text at their translated position", () => {
  const collector = createTextFitCollector("demo");
  const boxes: StockObstacleBox[] = [];
  const recording = {
    ...collector,
    withObstacles: () => {
      const scoped = collector.withObstacles();
      return {
        ...scoped,
        reportObstacle: (box: StockObstacleBox) => {
          boxes.push(box);
          scoped.reportObstacle(box);
        },
      };
    },
  };
  renderUnderCollector({
    themeId: "figtree-studio",
    children: (
      <>
        {makeFitLabel()}
        <TextFitObstacles>
          <TextFitTranslate x={300} y={0}>
            <TextFitObstacle
              box={{ xMin: -200, xMax: -100, yMin: 70, yMax: 110 }}
            />
          </TextFitTranslate>
        </TextFitObstacles>
      </>
    ),
    collector: recording,
  });
  assert.deepEqual(boxes, [{ xMin: 100, xMax: 200, yMin: 70, yMax: 110 }]);
  assert.equal(collector.toReport("r").ok, false);
});
test("translated text clears obstacles at its translated position", () => {
  const collector = createTextFitCollector("demo");
  renderUnderCollector({
    themeId: "figtree-studio",
    children: (
      <>
        <TextFitTranslate x={100} y={0}>
          <Text x={0} y={100} fit={{ slotId: "label", width: 400 }}>
            Hello world
          </Text>
        </TextFitTranslate>
        <TextFitObstacles>{makeFitObstacle()}</TextFitObstacles>
      </>
    ),
    collector,
  });
  assert.equal(collector.toReport("r").ok, false);
});

test("obstacle opt-in inside a translation preserves the shifted position", () => {
  const collector = createTextFitCollector("demo");
  renderUnderCollector({
    themeId: "figtree-studio",
    children: (
      <>
        {makeFitLabel()}
        <TextFitTranslate x={300} y={0}>
          <TextFitObstacles>
            <TextFitObstacle
              box={{ xMin: -200, xMax: -100, yMin: 70, yMax: 110 }}
            />
          </TextFitObstacles>
        </TextFitTranslate>
      </>
    ),
    collector,
  });
  assert.equal(collector.toReport("r").ok, false);
});
