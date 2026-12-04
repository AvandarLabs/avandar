import assert from "node:assert/strict";
import test from "node:test";
import {
  FIT_LABEL,
  FIT_OBSTACLE,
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
        {FIT_LABEL}
        {FIT_OBSTACLE}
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
        {FIT_LABEL}
        <TextFitObstacles>{FIT_OBSTACLE}</TextFitObstacles>
      </>
    ),
    collector,
  });
  assert.equal(collector.toReport("r").ok, false);
});
