/*
 * The spatial study: a rule lets two rows pass, the view moves on to the right
 * under titles that stand still, and a cache there grows by its one missing
 * column.
 */
import "../../../../tests/helpers/registerRemotionTestHooks";
import "./registerPresentationHooks";
import assert from "node:assert/strict";
import test from "node:test";
import study from "../../../../storyboards/explainers/study-spatial-continuation.json";
import { parseThemedMarkup } from "../../../../tests/helpers/parseThemedMarkup/parseThemedMarkup";
import { listFrames } from "../../../__tests__/ContinuityToken.fixtures";
import type {
  StudyChanges,
  StudyScene,
} from "./bodyTransitionStudies.fixtures";
// Loaded after the hooks register, so every renderer gets the test Remotion.
const {
  STUDY_OVERLAPS,
  drawDiagram,
  getBodyBounds,
  getStagePaint,
  isWithin,
  makeStudyScene,
  toStageBounds,
} = await import("./bodyTransitionStudies.fixtures");
const { drawHandoff } = await import("./drawnHandoff.fixtures");

const THEMES = ["classic", "avandar", "figtree-studio", "inter-studio"];
/** The film frames of the study's moments, and the beat they belong to. */
const FILM = {
  copiesLanded: 182,
  overlap: 216,
  secondRequest: 288,
  complete: 368,
  end: 456,
};
const VISITS: Readonly<StudyChanges> = {
  incomingInput: {
    columns: [
      { id: "key", label: "Case", cells: ["HF-01", "HF-02", "HF-02"] },
      { id: "name", label: "District", cells: ["North", "South", "South"] },
      { id: "value", label: "Items", cells: ["2", "4", "4"] },
      { id: "visits", label: "Visits", cells: ["1", "3", "2"] },
    ],
    cachedColumnIds: ["key", "name", "value"],
    requests: [
      { label: "Read names", columnIds: ["name"] },
      { label: "Read visits", columnIds: ["key", "visits"] },
    ],
    showSetNotation: false,
  },
};

/** The markup of a beat's diagram on a film frame, parsed. */
function _parseDiagram({
  scene,
  frame,
}: Readonly<{ scene: StudyScene; frame: number }>): {
  document: Document;
  markup: string;
} {
  const beatIndex = frame < scene.start ? 0 : 1;
  const markup = drawDiagram({
    scene,
    beatIndex,
    beatFrame: beatIndex === 0 ? frame : frame - scene.start,
  });
  return { document: parseThemedMarkup(markup), markup };
}

/** Where a film frame shows each word and box of its diagram. */
function _getPaint({
  scene,
  frame,
}: Readonly<{ scene: StudyScene; frame: number }>): ReturnType<
  typeof getStagePaint
> {
  const beatIndex = frame < scene.start ? 0 : 1;
  return getStagePaint({
    scene,
    beatIndex,
    beatFrame: beatIndex === 0 ? frame : frame - scene.start,
  });
}

/** The columns the cache holds and those it still misses. */
function _getColumns({
  scene,
  frame,
}: Readonly<{ scene: StudyScene; frame: number }>): {
  held: string[];
  missing: string[];
  hasRoute: boolean;
} {
  const { document } = _parseDiagram({ scene, frame });
  const list = (attribute: string) => {
    return Array.from(document.querySelectorAll(`[${attribute}]`)).map(
      (element) => {
        return element.getAttribute(attribute)!;
      },
    );
  };
  return {
    held: list("data-cache-column"),
    missing: list("data-missing-column"),
    hasRoute: list("data-missing-route").length > 0,
  };
}

/** Where the stage shows each cell's words of some columns in the cache. */
function _listCellPoints({
  scene,
  frame,
  columnIds,
}: Readonly<{
  scene: StudyScene;
  frame: number;
  columnIds: readonly string[];
}>): Array<ReturnType<typeof toStageBounds>> {
  const { document } = _parseDiagram({ scene, frame });
  return columnIds.flatMap((id) => {
    return Array.from(
      document.querySelectorAll(`[data-cache-cell="${id}"] text`),
    ).map((cell) => {
      const [x, y] = ["x", "y"].map((side) => {
        return Number(
          cell.getAttribute(side) ??
            cell.querySelector(`[${side}]`)?.getAttribute(side),
        );
      });
      assert.ok(Number.isFinite(x) && Number.isFinite(y));
      return toStageBounds({
        scene,
        beatIndex: 1,
        beatFrame: frame - scene.start,
        bounds: { left: x, right: x, top: y, bottom: y },
      });
    });
  });
}

STUDY_OVERLAPS.forEach(({ name, transition, overlap }) => {
  test(`both bodies only move left, edge to edge, at ${name}`, () => {
    const scene = makeStudyScene({ study, overlap, changes: { transition } });
    const frames = listFrames({
      from: scene.start * 4,
      until: (scene.start + scene.overlap) * 4,
    });
    frames.reduce((before, quarter) => {
      const frame = quarter / 4;
      const { beats, titles } = drawHandoff({ scene, frame });
      const [outgoing, incoming] = beats;
      assert.ok(outgoing && incoming, `f${frame}: a body is missing`);
      const gap = incoming.shift - outgoing.shift - 1600;
      assert.ok(Math.abs(gap) < 0.01, `f${frame}: a gap of ${gap}`);
      assert.ok(incoming.shift <= before, `f${frame}: turns back`);
      const visible = titles.filter(({ opacity }) => {
        return opacity > 0;
      });
      assert.ok(visible.length <= 1, `f${frame}: ${visible.length} titles`);
      visible.forEach(({ inLane }) => {
        assert.ok(inLane, `f${frame}: the title moves with a body`);
      });
      return incoming.shift;
    }, 1600);
  });
});

test("the bodies are blurred only around the fastest part of the move", () => {
  const scene = makeStudyScene({ study });
  const blurs = listFrames({ from: 0, until: scene.overlap }).map((frame) => {
    return drawHandoff({ scene, frame: scene.start + frame }).beats[1]!.blur;
  });
  const { transitionBlur } = scene.theme.semantic.motionBlur;
  assert.equal(blurs[12], transitionBlur);
  blurs.forEach((blur, frame) => {
    const isAround = Math.abs(frame - 12) < 6;
    assert.equal(blur > 0, isAround, `overlap frame ${frame}: ${blur}`);
  });
});

test("the question leaves whole, box and words, by f195", () => {
  THEMES.forEach((themeId) => {
    const scene = makeStudyScene({ study, themeId });
    assert.equal(drawHandoff({ scene, frame: 180 }).token, "The question");
    listFrames({ from: 195, until: 240 }).forEach((frame) => {
      const { token } = drawHandoff({ scene, frame });
      assert.equal(token, undefined, `${themeId} f${frame}`);
    });
  });
});

test("the rule, both rows and the border are readable until the move", () => {
  THEMES.forEach((themeId) => {
    const scene = makeStudyScene({ study, themeId });
    const settled = _parseDiagram({ scene, frame: 200 });
    listFrames({ from: FILM.copiesLanded, until: FILM.overlap }).forEach(
      (frame) => {
        const { document, markup } = _parseDiagram({ scene, frame });
        const passed = Array.from(
          document.querySelectorAll("[data-transfer-row]"),
        ).map((row) => {
          return `${row.getAttribute("data-transfer-row")} ${row.getAttribute("data-value")}`;
        });
        assert.deepEqual(passed, ["b 7", "d 9"], `f${frame}`);
        assert.ok(document.querySelector("[data-boundary]"));
        if (frame >= 190) {
          assert.equal(markup, settled.markup, `f${frame} still moves`);
        }
        const { labels, boxes } = _getPaint({ scene, frame });
        const outer = getBodyBounds(scene);
        [...labels, ...boxes].forEach((inner) => {
          const name = "label" in inner ? inner.label : "a box";
          assert.ok(
            isWithin({ inner, outer }),
            `${themeId} f${frame}: ${name} is cut ${JSON.stringify(inner)}`,
          );
        });
      },
    );
  });
});

test("every word and box of both diagrams is whole on every frame", () => {
  THEMES.forEach((themeId) => {
    const scene = makeStudyScene({ study, themeId });
    const outer = getBodyBounds(scene);
    listFrames({ from: 0, until: FILM.end })
      .filter((frame) => {
        return frame % 6 === 0;
      })
      .forEach((frame) => {
        const { labels } = _getPaint({ scene, frame });
        labels.forEach((inner) => {
          assert.ok(
            isWithin({ inner, outer }),
            `${themeId} f${frame}: ${inner.label} is cut`,
          );
        });
      });
  });
});

test("both cameras stand still through the overlap and what follows", () => {
  const scene = makeStudyScene({ study });
  const views = listFrames({ from: 204, until: FILM.end }).map((frame) => {
    return drawHandoff({ scene, frame }).beats.map((beat) => {
      return beat?.viewBox;
    });
  });
  const [before] = views[0];
  const after = views[views.length - 1][1];
  views.forEach(([outgoing = before, incoming = after], index) => {
    assert.equal(outgoing, before, `f${204 + index}`);
    assert.equal(incoming, after, `f${204 + index}`);
  });
});

test("the cache waits with its first request answered, then reads on", () => {
  const scene = makeStudyScene({ study });
  const waiting = _parseDiagram({ scene, frame: 240 });
  assert.ok(waiting.document.querySelector('[data-covered-request="0"]'));
  listFrames({ from: FILM.overlap, until: 266 }).forEach((frame) => {
    const { markup } = _parseDiagram({ scene, frame });
    assert.equal(markup, waiting.markup, `f${frame} plays too early`);
  });
  listFrames({ from: FILM.overlap, until: FILM.secondRequest }).forEach(
    (frame) => {
      const { missing, hasRoute } = _getColumns({ scene, frame });
      assert.ok(!hasRoute && missing.length === 0, `f${frame}`);
    },
  );
  const { hasRoute } = _getColumns({ scene, frame: FILM.secondRequest + 1 });
  assert.ok(hasRoute, "the second request has not set out");
});

test("no request card is ever drawn without its words", () => {
  const scene = makeStudyScene({ study });
  listFrames({ from: FILM.overlap, until: FILM.end }).forEach((frame) => {
    const labels = _getPaint({ scene, frame }).labels.map(({ label }) => {
      return label;
    });
    ["Read names", "Read items"].forEach((request) => {
      assert.ok(labels.includes(request), `f${frame}: ${request}`);
    });
  });
});

[
  { name: "Items", changes: {}, held: ["key", "name"], added: "value" },
  {
    name: "Visits",
    changes: VISITS,
    held: ["key", "name", "value"],
    added: "visits",
  },
].forEach(({ name, changes, held, added }) => {
  test(`only ${name} joins, at the right, whole on f368`, () => {
    const scene = makeStudyScene({ study, changes });
    const { complete, secondRequest } = FILM;
    const getHeld = (frame: number) => {
      return _getColumns({ scene, frame }).held;
    };
    assert.deepEqual(getHeld(complete - 1), held);
    listFrames({ from: complete, until: FILM.end }).forEach((frame) => {
      assert.deepEqual(getHeld(frame), [...held, added], `f${frame}`);
    });
    const listCells = (frame: number) => {
      return _listCellPoints({ scene, frame, columnIds: held });
    };
    const settled = listCells(secondRequest);
    assert.equal(settled.length, held.length * 3);
    listFrames({ from: secondRequest, until: complete + 1 }).forEach(
      (frame) => {
        listCells(frame).forEach(({ left, top }, index) => {
          const { left: x, top: y } = settled[index];
          assert.ok(Math.hypot(left - x, top - y) <= 1, `f${frame}`);
        });
      },
    );
  });
});

test("the set notation is at least 14 units high in every theme", () => {
  THEMES.forEach((themeId) => {
    const scene = makeStudyScene({ study, themeId });
    [240, 300, 380, 455].forEach((frame) => {
      const { document } = _parseDiagram({ scene, frame });
      const notation = document.querySelector<SVGTextElement>(
        "[data-set-notation]",
      )!;
      const size = Number.parseFloat(
        notation.getAttribute("font-size") ?? notation.style.fontSize,
      );
      assert.ok(size >= 14, `${themeId} f${frame}: ${size}`);
    });
  });
});

test("a rule of eight lets only d cross", () => {
  const changes = {
    outgoingInput: { predicate: { operator: ">=", threshold: 8 } },
  };
  const scene = makeStudyScene({ study, changes });
  listFrames({ from: 160, until: FILM.overlap }).forEach((frame) => {
    const { document } = _parseDiagram({ scene, frame });
    const passed = Array.from(
      document.querySelectorAll("[data-transfer-row]"),
    ).map((row) => {
      return row.getAttribute("data-transfer-row");
    });
    assert.deepEqual(passed, ["d"], `f${frame}`);
  });
});

test("without camera motion the bodies dissolve in place", () => {
  const scene = makeStudyScene({ study, changes: { cameraMotion: false } });
  listFrames({ from: 217, until: 240 }).forEach((frame) => {
    const { beats } = drawHandoff({ scene, frame });
    const [outgoing, incoming] = beats;
    assert.deepEqual([outgoing!.shift, incoming!.shift], [0, 0]);
    assert.ok(incoming!.opacity > 0 && incoming!.opacity < 1, `f${frame}`);
  });
});
