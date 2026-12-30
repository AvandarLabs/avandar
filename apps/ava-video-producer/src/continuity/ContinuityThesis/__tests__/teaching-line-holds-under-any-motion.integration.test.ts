/*
 * The teaching underline under every pace and curve a theme may name, with one
 * option at a time, and in a player that seeks.
 */
import "../../../../tests/helpers/registerRemotionTestHooks";
import "./registerMarkHooks";
import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import study from "../../../../storyboards/explainers/study-teaching-underline.json";
import type { VideoThemePatch } from "../../../videoTheme/videoTheme.types";
import type { DrawnStatement, ThesisScene } from "./thesisStudy.fixtures";
import type { TestContext } from "node:test";
import type { ReactElement } from "react";
// Loaded after the hooks register, so every renderer gets the test Remotion.
const { drawThesisMarkup, getCoverage, makeThesisScene, readStatements } =
  await import("./thesisStudy.fixtures");
const { readRows } = await import("./thesisInk.fixtures");
const { makeSceneElement } =
  await import("../../ContinuityScene/__tests__/bodyTransitionStudies.fixtures");
const { storyboardSchema } = await import("../../../storyboard/schema/schema");
const { StoryboardTimeline } =
  await import("../../../storyboard/schema/StoryboardTimeline");

const LONG =
  "Every quarterly report should jump quickly from a big question to a typographically happy page of plainly given figures.";
/** Curves that back off first, run back on the way, or swing past the end. */
const CURVES = {
  anticipating: [0.25, -1, 0.75, 2],
  reversing: [0.25, 2, 0.75, -1],
  overshooting: [0.34, 1.56, 0.64, 1],
};

function _makePatch(motion: object): readonly VideoThemePatch[] {
  return [{ other: { video: { semantic: { motion } } } }];
}

const MOTIONS = [
  { name: "tempo 0.8", patches: _makePatch({ tempo: 0.8 }) },
  { name: "tempo 1.5", patches: _makePatch({ tempo: 1.5 }) },
  { name: "no tempo", patches: _makePatch({ tempo: 0, staggerScale: 0 }) },
  ...Object.entries(CURVES).map(([name, easing]) => {
    return {
      name: `${name} curves`,
      patches: _makePatch({
        drawOn: { easing },
        reveal: { easing },
        depart: { easing },
        dissolve: { easing },
      }),
    };
  }),
];

function _range({
  from,
  to,
  step = 1,
}: Readonly<{ from: number; to: number; step?: number }>): number[] {
  return Array.from({ length: (to - from) / step + 1 }, (_, index) => {
    return from + index * step;
  });
}

type SceneFrame = { scene: ThesisScene; frame: number };

function _read({ scene, frame }: Readonly<SceneFrame>): DrawnStatement[] {
  return readStatements(drawThesisMarkup({ scene, frame }));
}

/** How much of the line under the last statement on a frame is drawn. */
function _readLine(at: Readonly<SceneFrame>): number {
  return getCoverage(_read(at).at(-1)!);
}

MOTIONS.forEach(({ name, patches }) => {
  test(`the line sets out on its cue and gets there under ${name}`, () => {
    [{}, { emphasis: LONG }].forEach((content) => {
      const scene = makeThesisScene({ patches, content });
      [95, 287].forEach((cue) => {
        assert.equal(_readLine({ scene, frame: cue - 0.25 }), 0);
        assert.ok(_readLine({ scene, frame: cue }) > 0, "nothing on the cue");
        const last = _range({ from: cue, to: cue + 30, step: 0.25 }).reduce(
          (before, frame) => {
            const covered = _readLine({ scene, frame });
            assert.ok(
              covered >= before && covered <= 1,
              `f${frame}: ${covered}`,
            );
            return covered;
          },
          0,
        );
        assert.equal(last, 1);
      });
    });
  });

  test(`one statement at a time is seen under ${name}`, () => {
    const scene = makeThesisScene({ patches });
    assert.ok(Math.min(..._read({ scene, frame: 0 })[0].strengths) === 1);
    _range({ from: 192, to: 209, step: 0.25 }).forEach((frame) => {
      const [leaving, coming] = _read({ scene, frame }).map(({ strengths }) => {
        return Math.max(...strengths);
      });
      assert.ok(leaving === 0 || coming === 0, `f${frame}`);
    });
    const [last] = _read({ scene, frame: 210 });
    assert.ok(Math.min(...last.strengths) >= 0.9, `${last.strengths}`);
  });
});

test("a line drawn in one frame is whole a frame after its cue", () => {
  const scene = makeThesisScene({ content: { underline: { drawFrames: 1 } } });
  assert.equal(_readLine({ scene, frame: 94.75 }), 0);
  assert.ok(_readLine({ scene, frame: 95 }) > 0);
  assert.equal(_readLine({ scene, frame: 96 }), 1);
});

test("the longest drawing its beat allows is whole before the beat leaves", () => {
  const scene = makeThesisScene({
    content: { underline: { drawFrames: 68 } },
    patches: _makePatch({ tempo: 0.8 }),
  });
  assert.equal(_readLine({ scene, frame: 192 - 12 }), 1);
});

test("each option changes only what it names", () => {
  const { settled, leads, underline, ...bare } =
    study.shots[0].props.beats[0].content;
  assert.ok(settled && leads && underline);
  const makeBare = (options: object) => {
    return makeThesisScene({
      content: {
        settled: undefined,
        leads: undefined,
        underline: undefined,
        ...options,
      },
    });
  };
  const describe = (options: object) => {
    const scene = makeBare(options);
    const [first] = _read({ scene, frame: 0 });
    const [later] = _read({ scene, frame: 150 });
    const rows = readRows({
      scene,
      statement: later,
      leads: "leads" in options,
    });
    return {
      isWholeAtOnce: Math.min(...first.strengths) === 1,
      isPlaced: rows.length === bare.lines.length + 1,
      takeawaySize: rows.at(-1)?.fontSize,
      // The theme draws for 28 frames, the study's own option for 21.
      isDrawnEarly: _readLine({ scene, frame: 116 }) === 1,
      isDrawn: _readLine({ scene, frame: 123 }) === 1,
      isSteady: Math.min(...later.strengths) === 1,
    };
  };
  const plain = { isDrawn: true, isSteady: true };
  // Without its options a statement sets no rows, and its line goes there and
  // back, so that it has covered the words sooner.
  const { isPlaced, isWholeAtOnce } = describe({});
  assert.deepEqual(
    { isPlaced, isWholeAtOnce },
    {
      isPlaced: false,
      isWholeAtOnce: false,
    },
  );
  assert.deepEqual(describe({ settled: true }), {
    ...plain,
    isWholeAtOnce: true,
    isPlaced: true,
    takeawaySize: 30,
    isDrawnEarly: false,
  });
  assert.deepEqual(describe({ leads: "emphasis" }), {
    ...plain,
    isWholeAtOnce: false,
    isPlaced: true,
    takeawaySize: 63,
    isDrawnEarly: false,
  });
  assert.deepEqual(describe({ underline: { drawFrames: 21 } }), {
    ...plain,
    isWholeAtOnce: false,
    isPlaced: true,
    takeawaySize: 30,
    isDrawnEarly: true,
  });
});

test("a caption says its own takeaway, and never two at once", () => {
  const cues = StoryboardTimeline.absoluteCues(storyboardSchema.parse(study));
  const { beats } = study.shots[0].props;
  _range({ from: 0, to: 401 }).forEach((frame) => {
    const shown = cues.filter(({ startFrame, endFrame }) => {
      return frame >= startFrame && frame < endFrame;
    });
    assert.ok(shown.length <= 1, `f${frame}`);
    shown.forEach(({ text }) => {
      assert.equal(text, beats[frame < 192 ? 0 : 1].content.emphasis);
    });
    assert.ok(frame < 192 || frame > 209 || shown.length === 0, `f${frame}`);
  });
});

/** Puts a page in place for React and takes it away after the test. */
function _makePage(context: TestContext): Document {
  const { window } = new JSDOM("<main></main>");
  const globals = {
    window,
    document: window.document,
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  const previous = Object.getOwnPropertyDescriptors(globalThis);
  Object.assign(globalThis, globals);
  context.after(() => {
    Object.keys(globals).forEach((key) => {
      const descriptor = previous[key];
      if (descriptor) {
        Object.defineProperty(globalThis, key, descriptor);
      } else {
        Reflect.deleteProperty(globalThis, key);
      }
    });
    window.close();
  });
  return window.document;
}

/** Markup with its attributes and styles in one order. */
function _normalize(markup: string): string {
  return markup.replace(/<(\w+)((?: [\w-]+="[^"]*")+)>/gu, (_, tag, fields) => {
    const sorted = Array.from(
      String(fields).matchAll(/([\w-]+)="([^"]*)"/gu),
      ([, name, value]) => {
        const parts = value.split(name === "style" ? /;\s*/u : /$/u);
        return `${name}="${parts.filter(Boolean).sort().join(";")}"`;
      },
    ).sort();
    return `<${tag} ${sorted.join(" ")}>`;
  });
}

function _makeTree(page: Document) {
  const container = page.createElement("div");
  const root = createRoot(container);
  return {
    draw: async (element: ReactElement): Promise<string> => {
      await act(() => {
        root.render(element);
      });
      return _normalize(container.innerHTML);
    },
    unmount: async (): Promise<void> => {
      await act(() => {
        root.unmount();
      });
    },
  };
}

test("a player that seeks shows what a fresh draw does", async (context) => {
  const page = _makePage(context);
  const scene = makeThesisScene({ content: { emphasis: LONG } });
  const cues = [
    0, 94, 95, 106, 116, 191, 192, 195, 197, 199, 201, 203, 206, 209, 210, 286,
    287, 298, 308, 401,
  ];
  const jumps = cues.map((_, index) => {
    return cues[(index * 7) % cues.length] + (index % 2) / 4;
  });
  const mounted = _makeTree(page);
  const seen = await [...cues, ...[...cues].reverse(), ...jumps].reduce<
    Promise<Set<string>>
  >(async (before, frame) => {
    const pictures = await before;
    const element = makeSceneElement({ scene, frame });
    const fresh = _makeTree(page);
    const expected = await fresh.draw(element);
    await fresh.unmount();
    assert.equal(await mounted.draw(element), expected, `f${frame}`);
    return pictures.add(expected);
  }, Promise.resolve(new Set<string>()));
  await mounted.unmount();
  assert.ok(seen.size > 14, `${seen.size} different pictures`);
});
