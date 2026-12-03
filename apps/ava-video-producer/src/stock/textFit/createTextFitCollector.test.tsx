import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { BUILT_IN_VIDEO_THEMES } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { Text } from "../graphics-common/Text";
import { createTextFitCollector } from "./createTextFitCollector";
import { TextFitCollectorContext } from "./TextFitCollectorContext";
import { TextFitObstacle } from "./TextFitObstacle";
import { TextFitObstacles } from "./TextFitObstacles";
import type { ReactNode } from "react";

function _render(
  themeId: string,
  children: ReactNode,
  collector?: ReturnType<typeof createTextFitCollector>,
): string {
  const snapshot = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
  });
  const source = VideoThemeSnapshots.toSource({ snapshot, overrideIds: [] });
  return renderToStaticMarkup(
    <VideoThemeProvider source={source} element="none">
      <TextFitCollectorContext.Provider value={collector}>
        <svg>{children}</svg>
      </TextFitCollectorContext.Provider>
    </VideoThemeProvider>,
  );
}

const label = (
  <Text x={100} y={100} fit={{ slotId: "label", width: 400 }}>
    Hello world
  </Text>
);
const obstacle = (
  <TextFitObstacle box={{ xMin: 100, xMax: 300, yMin: 70, yMax: 110 }} />
);

test("a shape painted after text clears the text", () => {
  const collector = createTextFitCollector({ item: "demo" });
  _render(
    "figtree-studio",
    <TextFitObstacles>
      {label}
      {obstacle}
    </TextFitObstacles>,
    collector,
  );
  assert.equal(collector.toReport("r").ok, false);
});

test("a shape painted before text does not clear the text", () => {
  const collector = createTextFitCollector({ item: "demo" });
  _render(
    "figtree-studio",
    <TextFitObstacles>
      {obstacle}
      {label}
    </TextFitObstacles>,
    collector,
  );
  assert.equal(collector.toReport("r").ok, true);
});

test("Text reports a too-wide line to the collector and does not throw", () => {
  const collector = createTextFitCollector({ item: "demo" });
  _render(
    "figtree-studio",
    <Text
      x={100}
      y={100}
      fit={{ slotId: "label", fieldPath: ["label"], width: 20 }}
    >
      A long label here
    </Text>,
    collector,
  );
  const report = collector.toReport("r");
  assert.equal(report.ok, false);
  assert.equal(report.issues[0].slotId, "label");
  assert.equal(report.issues[0].item, "demo");
  assert.equal(report.issues[0].reason, "word-overflow");
  assert.deepEqual(report.issues[0].fieldPath, ["label"]);
});

test("Text passes when its fit width holds the measured run", () => {
  const collector = createTextFitCollector({ item: "demo" });
  _render(
    "figtree-studio",
    <Text x={100} y={100} fit={{ slotId: "label", width: 400 }}>
      A long label here
    </Text>,
    collector,
  );
  const report = collector.toReport("r");
  assert.equal(report.ok, true);
  assert.ok(report.layouts.label);
});

test("a collector never changes classic markup", () => {
  const children = (
    <Text x={100} y={100} fit={{ slotId: "label", width: 400 }}>
      Hello
    </Text>
  );
  const collector = createTextFitCollector({ item: "demo" });
  assert.equal(
    _render("classic", children, collector),
    _render("classic", children),
  );
});

test("the same slot sampled at several frames is reported once with its frames", () => {
  const collector = createTextFitCollector({ item: "demo" });
  const children = (
    <Text x={100} y={100} fit={{ slotId: "label", width: 20 }}>
      A long label here
    </Text>
  );
  [0, 10].forEach((frame) => {
    collector.setFrame(frame);
    _render("figtree-studio", children, collector);
  });
  const report = collector.toReport("r");
  assert.equal(report.issues.length, 1);
  assert.deepEqual(
    collector.getIssueFrames().get("label|word-overflow"),
    [0, 10],
  );
});
