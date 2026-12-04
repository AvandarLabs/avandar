import assert from "node:assert/strict";
import test from "node:test";
import {
  FIT_LABEL,
  FIT_OBSTACLE,
  renderUnderCollector,
} from "../__tests__/textFitTestHelpers";
import { createTextFitCollector } from "../createTextFitCollector/createTextFitCollector";
import { TextFitObstacles } from "../TextFitObstacles/TextFitObstacles";
import { TextFitVisible } from "./TextFitVisible";

test("invisible shapes do not clear earlier text", () => {
  const collector = createTextFitCollector("demo");
  renderUnderCollector({
    themeId: "figtree-studio",
    children: (
      <>
        {FIT_LABEL}
        <TextFitObstacles>
          <TextFitVisible isVisible={false}>{FIT_OBSTACLE}</TextFitVisible>
        </TextFitObstacles>
      </>
    ),
    collector,
  });
  assert.equal(collector.toReport("r").ok, true);
});
test("visible shapes clear earlier text", () => {
  const collector = createTextFitCollector("demo");
  renderUnderCollector({
    themeId: "figtree-studio",
    children: (
      <>
        {FIT_LABEL}
        <TextFitObstacles>
          <TextFitVisible isVisible>{FIT_OBSTACLE}</TextFitVisible>
        </TextFitObstacles>
      </>
    ),
    collector,
  });
  assert.equal(collector.toReport("r").ok, false);
});

test("obstacle opt-in inside a hidden scope keeps shapes invisible", () => {
  const collector = createTextFitCollector("demo");
  renderUnderCollector({
    themeId: "figtree-studio",
    children: (
      <>
        {FIT_LABEL}
        <TextFitVisible isVisible={false}>
          <TextFitObstacles>{FIT_OBSTACLE}</TextFitObstacles>
        </TextFitVisible>
      </>
    ),
    collector,
  });
  assert.equal(collector.toReport("r").ok, true);
});
