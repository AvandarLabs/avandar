import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { exerciseBatch01Paint } from "../../__tests__/batch01Paint.fixtures";
import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { Pill } from "../../graphics-common/Pill";
import { Text } from "../../graphics-common/Text";
import { FitText } from "../../primitives/FitText/FitText";
import { stockContracts } from "../../registry/stockContracts";
import { createTextFitCollector } from "../createTextFitCollector/createTextFitCollector";
import { getTextFitInsideOwnBounds } from "../getTextFitInsideOwnBounds";
import { PaintMeasuredTextFitContext } from "../usePaintMeasuredTextFit";
import { TextFitCollectorContext } from "../useTextFitCollector";
import {
  createGraphicTextPatch,
  getSourceWithThemePatch,
} from "./ownBoxStockTextFitTestHelpers";
import type {
  VideoThemePatch,
  VideoThemeSource,
} from "../../../videoTheme/videoTheme.types";
import type { ReactNode } from "react";

const CLASSIC = getSourceWithThemePatch("classic", {});
const CURATED = getSourceWithThemePatch("figtree-studio", {});
const FIT = { slotId: "badge", fieldPath: ["labels", 0, "title"] };
const CLASSIC_WRAP_DETAIL =
  "An unbreakable word cannot fit within the declared width.";

type DrawOptions = {
  node: ReactNode;
  source: VideoThemeSource;
  mode: boolean | undefined;
  collector?: ReturnType<typeof createTextFitCollector>;
};

function _draw({ node, source, mode, collector }: Readonly<DrawOptions>) {
  return renderToStaticMarkup(
    <VideoThemeProvider source={source} element="none">
      <PaintMeasuredTextFitContext.Provider value={mode}>
        <TextFitCollectorContext.Provider value={collector}>
          {node}
        </TextFitCollectorContext.Provider>
      </PaintMeasuredTextFitContext.Provider>
    </VideoThemeProvider>,
  );
}

test("Capability Matrix drawing names the indexed field in its fit issue", () => {
  const preset = "capability-matrix";
  const input = stockContracts[preset].defaultInput;
  const options = input.options.map((option, index) => {
    return index === 0 ? { ...option, label: "W".repeat(18) } : option;
  });
  const patch = createGraphicTextPatch({ data: { lineHeight: 35 } });
  const request = { preset, input: { ...input, options } } as const;
  const classic = exerciseBatch01Paint(request, [patch], 150, "classic");
  assert.equal(classic.report.ok, true, JSON.stringify(classic.report.issues));
  assert.match(classic.draw(), /aria-label="W{18}"/u);

  const curated = exerciseBatch01Paint(request, [patch], 150, "figtree-studio");
  assert.equal(curated.report.ok, false);
  assert.partialDeepStrictEqual(curated.report.issues, [
    {
      slotId: "options.pocket.label",
      fieldPath: ["input", "options", 0, "label"],
      field: "input.options.0.label",
      reason: "height-overflow",
    },
  ]);
  assert.throws(
    curated.draw,
    /Text slot stock-graphic\/options\.pocket\.label: height-overflow.*options\.0\.label/u,
  );
});

const ALIASED_PRIMITIVES = {
  Text: (
    <Text x={970} y={300} fit={FIT}>
      Badge
    </Text>
  ),
  Pill: (
    <Pill
      x={910}
      y={300}
      width={140}
      text="Badge"
      color="currentColor"
      fit={FIT}
    />
  ),
  MeasuredSvgText: (
    <MeasuredSvgText role="data" fit={FIT}>
      <text x={970} y={300} fontSize={16}>
        Badge
      </text>
    </MeasuredSvgText>
  ),
};

Object.entries(ALIASED_PRIMITIVES).forEach(([name, node]) => {
  test(`${name} includes its distinct authored field in the fit error`, () => {
    const collector = createTextFitCollector(
      "test-stock",
      getTextFitInsideOwnBounds,
    );
    _draw({ node, source: CURATED, mode: true, collector });
    const issue = collector.toReport(0).issues[0];
    assert.equal(issue?.slotId, FIT.slotId);
    assert.equal(issue.reason, "word-overflow");
    assert.deepEqual(issue.fieldPath, FIT.fieldPath);
    assert.throws(() => {
      return _draw({ node, source: CURATED, mode: true });
    }, /stock-graphic\/badge: word-overflow.*labels\.0\.title/u);
  });
});

test("Classic wrapped text keeps its line budget past its own box", () => {
  const classicRole =
    makeResolvedVideoThemeFromSource(CLASSIC).semantic.text.graphic.data;
  const curatedRole =
    makeResolvedVideoThemeFromSource(CURATED).semantic.text.graphic.data;
  const slot = {
    ...FIT,
    item: "test-stock",
    tokenPath: "text.graphic.data",
    policy: "wrap" as const,
    text: "Wind map",
    role: classicRole,
    fontSize: 14,
    x: 0,
    y: 30,
    width: 50,
    maxLines: 2,
    availableBounds: { x: 0, y: 0, width: 50, height: 31 },
  };
  const oneLine = getTextFitInsideOwnBounds({ ...slot, maxLines: 1 });
  assert.equal(oneLine.ok, false);
  assert.equal(oneLine.issues[0]?.reason, "line-overflow");

  const curated = getTextFitInsideOwnBounds({ ...slot, role: curatedRole });
  assert.equal(curated.ok, false);
  assert.equal(curated.issues[0]?.reason, "height-overflow");

  const classic = getTextFitInsideOwnBounds(slot);
  assert.ok(classic.ok, JSON.stringify(classic));
  assert.equal(classic.value.profile, "classic");
  assert.deepEqual(classic.value.lines, ["Wind", "map"]);
  const secondBaseline = slot.y + classic.value.style.lineHeight;
  const { y, height } = slot.availableBounds;
  assert.ok(secondBaseline > y + height);
});

const CLASSIC_FIT_TEXT = (
  <FitText
    x={100}
    y={300}
    width={18}
    maxLines={1}
    fontSize={16}
    text="Wide label"
    fit={FIT}
  />
);

test("paint-measured FitText keeps the original Classic wrapping detail alongside its identity", () => {
  const collector = createTextFitCollector(
    "test-stock",
    getTextFitInsideOwnBounds,
  );
  _draw({ node: CLASSIC_FIT_TEXT, source: CLASSIC, mode: true, collector });
  const issue = collector.toReport(0).issues[0];
  assert.equal(issue?.message, CLASSIC_WRAP_DETAIL);
  assert.throws(
    () => {
      return _draw({ node: CLASSIC_FIT_TEXT, source: CLASSIC, mode: true });
    },
    (error) => {
      assert.ok(error instanceof Error);
      assert.match(
        error.message,
        /Text slot stock-graphic\/badge: word-overflow.*labels\.0\.title/u,
      );
      assert.ok(error.message.includes(CLASSIC_WRAP_DETAIL));
      return true;
    },
  );
});

test("declared FitText retains the original Classic wrapping error", () => {
  assert.throws(
    () => {
      return _draw({ node: CLASSIC_FIT_TEXT, source: CLASSIC, mode: false });
    },
    { message: CLASSIC_WRAP_DETAIL },
  );
});

test("declared Text retains its slot-only overflow message", () => {
  const node = (
    <Text x={100} y={300} fit={{ ...FIT, width: 2 }}>
      Badge
    </Text>
  );
  assert.throws(
    () => {
      return _draw({ node, source: CURATED, mode: false });
    },
    { message: "stock-graphic/badge: word-overflow" },
  );
});

test("own-bounds Text omits missing or redundant authored fields", () => {
  [[], ["badge"]].forEach((fieldPath) => {
    const node = (
      <Text x={970} y={300} fit={{ ...FIT, fieldPath }}>
        Badge
      </Text>
    );
    assert.throws(
      () => {
        return _draw({ node, source: CURATED, mode: true });
      },
      { message: "stock-graphic/badge: word-overflow" },
    );
  });
});

test("a checked slotContext retains its slot-only overflow message", () => {
  const { body } =
    makeResolvedVideoThemeFromSource(CURATED).semantic.text.graphic;
  const node = (
    <Text
      x={100}
      y={300}
      slotContext={{
        ...FIT,
        item: "declared",
        tokenPath: "text.graphic.body",
        text: "Badge",
        x: 100,
        y: 300,
        fontSize: body.fontSize,
        policy: "single-line",
        width: 2,
        role: body,
      }}
    >
      Badge
    </Text>
  );
  assert.throws(
    () => {
      return _draw({ node, source: CURATED, mode: true });
    },
    { message: "declared/badge: word-overflow" },
  );
});

test("paint-measured text with explicit slotContext retains its original error", () => {
  const { body } =
    makeResolvedVideoThemeFromSource(CLASSIC).semantic.text.graphic;
  const node = (
    <Text
      x={100}
      y={300}
      slotContext={{
        ...FIT,
        item: "declared",
        tokenPath: "text.graphic.body",
        text: "Expected context text",
        x: 100,
        y: 300,
        fontSize: body.fontSize,
        policy: "single-line",
        width: 150,
        role: body,
      }}
    >
      Different text
    </Text>
  );
  assert.throws(
    () => {
      return _draw({ node, source: CLASSIC, mode: true });
    },
    { message: "declared/badge: invalid-input slotContext" },
  );
});

const SHADOWED_PILL: VideoThemePatch = {
  other: {
    video: {
      atomic: {
        textShadow: { soft: { offsetX: 0, offsetY: 2, blur: 4, alpha: 0.5 } },
      },
      semantic: {
        text: { graphic: { pill: { textShadow: "$atomic.textShadow.soft" } } },
      },
    },
  },
};

["classic", "figtree-studio", "inter-studio"].forEach((themeId) => {
  test(`${themeId} Pill draws the same markup in paint-measured and declared modes`, () => {
    const source = getSourceWithThemePatch(themeId, SHADOWED_PILL);
    [undefined, FIT].forEach((fit) => {
      const node = (
        <Pill
          x={100}
          y={300}
          width={140}
          text="Badge"
          color="currentColor"
          fit={fit}
        />
      );
      const drawn = _draw({ node, source, mode: true });
      assert.equal(drawn, _draw({ node, source, mode: false }));
      assert.match(drawn, /<text\b[^>]*filter="url\(#/u);
      if (themeId !== "classic") {
        assert.ok(drawn.includes(`data-text-slot="${fit?.slotId ?? "pill"}"`));
      }
    });
  });
});
