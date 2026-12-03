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
import { TextFitTranslate } from "./TextFitTranslate";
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
test("translated obstacles clear text at their translated position", () => {
  const collector = createTextFitCollector({ item: "demo" });
  const boxes: Array<{
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
  }> = [];
  const recording = {
    ...collector,
    withObstacles: () => {
      const scoped = collector.withObstacles();
      return {
        ...scoped,
        reportObstacle: (box: (typeof boxes)[number]) => {
          boxes.push(box);
          scoped.reportObstacle(box);
        },
      };
    },
  };
  _render(
    "figtree-studio",
    <>
      {label}
      <TextFitObstacles>
        <TextFitTranslate x={300} y={0}>
          <TextFitObstacle
            box={{ xMin: -200, xMax: -100, yMin: 70, yMax: 110 }}
          />
        </TextFitTranslate>
      </TextFitObstacles>
    </>,
    recording,
  );
  assert.deepEqual(boxes, [{ xMin: 100, xMax: 200, yMin: 70, yMax: 110 }]);
  assert.equal(collector.toReport("r").ok, false);
});
test("translated text clears obstacles at its translated position", () => {
  const collector = createTextFitCollector({ item: "demo" });
  _render(
    "figtree-studio",
    <>
      <TextFitTranslate x={100} y={0}>
        <Text x={0} y={100} fit={{ slotId: "label", width: 400 }}>
          Hello world
        </Text>
      </TextFitTranslate>
      <TextFitObstacles>{obstacle}</TextFitObstacles>
    </>,
    collector,
  );
  assert.equal(collector.toReport("r").ok, false);
});

test("obstacle opt-in inside a translation preserves the shifted position", () => {
  const collector = createTextFitCollector({ item: "demo" });
  _render(
    "figtree-studio",
    <>
      {label}
      <TextFitTranslate x={300} y={0}>
        <TextFitObstacles>
          <TextFitObstacle
            box={{ xMin: -200, xMax: -100, yMin: 70, yMax: 110 }}
          />
        </TextFitObstacles>
      </TextFitTranslate>
    </>,
    collector,
  );
  assert.equal(collector.toReport("r").ok, false);
});
