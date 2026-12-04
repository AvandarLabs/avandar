import assert from "node:assert/strict";
import test from "node:test";
import {
  makeFitLabel,
  makeFitObstacle,
  renderUnderCollector,
} from "../__tests__/textFitTestHelpers";
import { createTextFitCollector } from "../createTextFitCollector/createTextFitCollector";
import { TextFitObstacles } from "./TextFitObstacles";

test("shapes are ignored outside the obstacle scope", () => {
  const collector = createTextFitCollector("demo");
  renderUnderCollector({
    themeId: "figtree-studio",
    children: (
      <>
        {makeFitLabel()}
        {makeFitObstacle()}
      </>
    ),
    collector,
  });
  assert.equal(collector.toReport("r").ok, true);
});
test("shapes in the obstacle scope clear earlier text", () => {
  const collector = createTextFitCollector("demo");
  renderUnderCollector({
    themeId: "figtree-studio",
    children: (
      <>
        {makeFitLabel()}
        <TextFitObstacles>{makeFitObstacle()}</TextFitObstacles>
      </>
    ),
    collector,
  });
  assert.equal(collector.toReport("r").ok, false);
});
