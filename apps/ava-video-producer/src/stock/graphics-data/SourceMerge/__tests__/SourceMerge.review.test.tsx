import assert from "node:assert/strict";
import test from "node:test";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { makeStockTextExtremes } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import {
  sourceMergeChangedInput,
  sourceMergeDefaultInput,
} from "../../../presets/SourceMerge/SourceMerge.fixtures";
import {
  BUILT_IN_EXTREMES,
  countMatches,
  getDestinationOpacity,
  getFrontLength,
  getHookedTags,
  getInkBounds,
  getTagAttributes,
  makeSourceMergeElement,
  MARGIN_282_PATCHES,
  renderSourceMerge,
  THICK_MERGE_EXTREME,
  VISIBLE_OPACITY,
  WILDEST_EXTREME,
  type SourceMergeRenderOptions,
} from "./sourceMergeMarkup";

test("packet-off fronts are painted on their cue frames at quarter frames", () => {
  BUILT_IN_EXTREMES.forEach((extreme) => {
    const draw = (frame: number): string => {
      return renderSourceMerge({
        frame,
        input: sourceMergeChangedInput,
        extreme,
      });
    };
    const front = (frame: number): number => {
      return getFrontLength({
        markup: draw(frame),
        hook: `data-merge-front="0"`,
      });
    };
    const output = (frame: number): number => {
      return getFrontLength({
        markup: draw(frame),
        hook: `data-merge-output-front="true"`,
      });
    };
    assert.equal(front(37.75), 0, `${extreme.name}: no front before f38`);
    assert.ok(
      front(38) >= 3,
      `${extreme.name}: source front painted at f38: ${front(38)}`,
    );
    assert.ok(
      front(38.25) >= 3,
      `${extreme.name}: source front painted at f38.25`,
    );
    assert.equal(output(89.75), 0, `${extreme.name}: no output before f90`);
    assert.ok(
      output(90) >= 3,
      `${extreme.name}: output painted at f90: ${output(90)}`,
    );
    assert.ok(output(90.25) >= 3, `${extreme.name}: output painted at f90.25`);
    assert.equal(
      countMatches({ markup: draw(90), pattern: /data-merge-dot=/g }),
      0,
      `${extreme.name}: no dot with packets off`,
    );
  });
});

test("the destination stays unpainted through f107.75 and is painted at f108", () => {
  BUILT_IN_EXTREMES.forEach((extreme) => {
    [107, 107.25, 107.5, 107.75].forEach((frame) => {
      assert.equal(
        getDestinationOpacity(renderSourceMerge({ frame, extreme })),
        0,
        `${extreme.name}: destination unpainted at f${frame}`,
      );
    });
    const at108 = getDestinationOpacity(
      renderSourceMerge({ frame: 108, extreme }),
    );
    assert.ok(
      at108 >= VISIBLE_OPACITY,
      `${extreme.name}: destination painted at f108: ${at108}`,
    );
    assert.equal(
      getDestinationOpacity(renderSourceMerge({ frame: 114, extreme })),
      1,
      `${extreme.name}: destination readable at f114`,
    );
  });
});

test("graphic margin 282 paints finite ports at quarter frames for every count", () => {
  const counts = [1, 2, 3].map((count) => {
    return {
      ...sourceMergeDefaultInput,
      sources: sourceMergeDefaultInput.sources.slice(0, count),
    };
  });
  counts.forEach((input, countIndex) => {
    const frames = [37.75, 38, 61.75, 62, 62.25, 69, 76, 90, 108, 150];
    frames.forEach((frame) => {
      const markup = renderSourceMerge({
        frame,
        input,
        patches: MARGIN_282_PATCHES,
      });
      assert.doesNotMatch(
        markup,
        /NaN|Infinity/u,
        `${countIndex + 1} sources at f${frame} under margin 282`,
      );
      getHookedTags({ markup, hook: "data-merge-arrived=" }).forEach(
        ({ attrs }) => {
          assert.ok(
            Number.isFinite(Number(attrs.cx)) &&
              Number.isFinite(Number(attrs.cy)),
            `finite arrived port at f${frame}: ${attrs.cx},${attrs.cy}`,
          );
        },
      );
    });
  });
});

test("wildest lines keep the output ink on its centerline and clear of the destination", () => {
  const outputFrames = [90, 90.25, 99, 99.25, 107.75, 108, 108.25, 150];
  outputFrames.forEach((frame) => {
    const markup = renderSourceMerge({ frame, extreme: WILDEST_EXTREME });
    const bounds = getInkBounds({
      markup,
      hook: `data-merge-output-front="true"`,
    });
    assert.ok(
      bounds.top >= 323 - 14 && bounds.bottom <= 323 + 14,
      `f${frame}: output ink y ${bounds.top}..${bounds.bottom}`,
    );
    assert.ok(
      bounds.right <= 662 + 8,
      `f${frame}: output covers the destination past x${bounds.right}`,
    );
    assert.ok(
      bounds.left >= 547 - 14,
      `f${frame}: output starts at x${bounds.left}, off the hub edge`,
    );
  });
  [40, 55.25, 61.75, 62].forEach((frame) => {
    const markup = renderSourceMerge({ frame, extreme: WILDEST_EXTREME });
    const bounds = getInkBounds({
      markup,
      hook: `data-merge-front="0"`,
    });
    assert.ok(
      bounds.left >= 290 - 14 && bounds.right <= 508 + 14,
      `f${frame}: source front ink x ${bounds.left}..${bounds.right}`,
    );
    assert.ok(
      bounds.bottom - bounds.top <= 160,
      `f${frame}: source front ink height ${bounds.bottom - bounds.top}`,
    );
  });
});

test("the thickest merge rim leaves every arrived port painted on top with a ring", () => {
  [62, 62.25, 76, 108, 150].forEach((frame) => {
    const markup = renderSourceMerge({
      frame,
      extreme: THICK_MERGE_EXTREME,
    });
    const hub = [...markup.matchAll(/<circle[^>]*>/gu)].find((match) => {
      const attrs = getTagAttributes(match[0]);
      return attrs.cx === "508" && attrs.cy === "323" && attrs.r === "39";
    });
    assert.ok(hub, `hub circle at f${frame}`);
    const arrived = getHookedTags({
      markup,
      hook: "data-merge-arrived=",
    });
    const rings = getHookedTags({
      markup,
      hook: "data-merge-arrived-ring=",
    });
    assert.ok(arrived.length > 0, `arrived ports at f${frame}`);
    assert.equal(
      rings.length,
      arrived.length,
      `one contrasting ring per port at f${frame}`,
    );
    arrived.forEach(({ at, attrs }, portIndex) => {
      assert.ok(at > hub.index, `port after the rim at f${frame}`);
      const ring = rings[portIndex];
      assert.ok(ring.at > hub.index, `ring after the rim at f${frame}`);
      assert.ok(
        Number(ring.attrs.r) > Number(attrs.r),
        `ring is wider than its port at f${frame}`,
      );
      assert.notEqual(
        ring.attrs.fill,
        attrs.fill,
        `ring differs from the port fill at f${frame}`,
      );
    });
  });
});

test("contacts hold on the built-in themes and the text steps this preset reads", () => {
  const rows = [
    ...BUILT_IN_EXTREMES,
    ...makeStockTextExtremes({
      fontSizeSteps: [],
      textRoles: ["title", "secondary", "pill", "note"],
    }),
  ];
  rows.forEach((extreme) => {
    assert.equal(
      countMatches({
        markup: renderSourceMerge({ frame: 61.75, extreme }),
        pattern: /data-merge-arrived=/g,
      }),
      0,
      `${extreme.name}: none arrived at f61.75`,
    );
    assert.equal(
      countMatches({
        markup: renderSourceMerge({ frame: 62, extreme }),
        pattern: /data-merge-arrived=/g,
      }),
      1,
      `${extreme.name}: first contact at f62`,
    );
    assert.equal(
      getDestinationOpacity(renderSourceMerge({ frame: 150, extreme })),
      1,
      `${extreme.name}: complete by f150`,
    );
  });
});

test("consumer stock frames show no destination before its contact", () => {
  [60.45, 99.55].forEach((frame) => {
    assert.equal(
      getDestinationOpacity(renderSourceMerge({ frame })),
      0,
      `no destination presented as a result at stock f${frame}`,
    );
  });
  [127.6, 139.5, 150].forEach((frame) => {
    assert.equal(
      getDestinationOpacity(renderSourceMerge({ frame })),
      1,
      `destination settled at stock f${frame}`,
    );
  });
  assert.ok(
    getFrontLength({
      markup: renderSourceMerge({ frame: 99.55 }),
      hook: `data-merge-output-front="true"`,
    }) >= 3,
    "output travel is under way at stock f99.55",
  );
});

type SeekCase = {
  name: string;
  options: Omit<SourceMergeRenderOptions, "frame">;
  frames: number[];
  read: (markup: string) => unknown;
};

const SEEK_CASES: Array<Readonly<SeekCase>> = [
  {
    name: "packet-off launch",
    options: { input: sourceMergeChangedInput },
    frames: [150, 37.75, 90, 38, 89.75, 108, 107.75, 62, 90.25],
    read: (markup) => {
      return [
        getFrontLength({ markup, hook: `data-merge-front="0"` }),
        getFrontLength({
          markup,
          hook: `data-merge-output-front="true"`,
        }),
        getDestinationOpacity(markup),
      ];
    },
  },
  {
    name: "wildest output",
    options: { extreme: WILDEST_EXTREME },
    frames: [108, 90, 150, 99.25, 90.25],
    read: (markup) => {
      return getInkBounds({
        markup,
        hook: `data-merge-output-front="true"`,
      });
    },
  },
  {
    name: "thick rim ports",
    options: { extreme: THICK_MERGE_EXTREME },
    frames: [150, 62, 76, 62.25],
    read: (markup) => {
      return getHookedTags({ markup, hook: "data-merge-arrived=" }).map(
        ({ attrs }) => {
          return [attrs.cx, attrs.cy, attrs.fill];
        },
      );
    },
  },
  {
    name: "margin 282",
    options: { patches: MARGIN_282_PATCHES },
    frames: [62, 150, 38, 62.25],
    read: (markup) => {
      assert.doesNotMatch(markup, /NaN|Infinity/u);
      return getHookedTags({ markup, hook: "data-merge-arrived=" }).length;
    },
  },
];

test("mounted seeks paint the same cues as fresh draws at quarter frames", async (context) => {
  const tree = mountInDom(context);
  for (const { name, options, frames, read } of SEEK_CASES) {
    for (const frame of frames) {
      const element = makeSourceMergeElement({ ...options, frame });
      const mounted = await tree.draw(element);
      const fresh = await tree.drawFresh(element);
      assert.deepEqual(
        read(mounted),
        read(fresh),
        `${name}: mounted seek to f${frame} matches a fresh draw`,
      );
    }
  }
});
