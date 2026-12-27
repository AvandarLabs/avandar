import assert from "node:assert/strict";
import test from "node:test";
import { getStockRequestTextFitReport } from "../../../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { pairedContrastContract } from "../PairedContrast.contract";
import {
  DEFAULT_INPUT,
  textRegressionInputs,
} from "../PairedContrast.fixtures";
import {
  assertBandClearance,
  drawStockThemed,
  getAttributeFromTag,
  getBandFromMarkup,
  getCriterionGroupFromMarkup,
  getCriterionInkFromMarkup,
  getStudioInkFromMarkup,
  renderPairedContrast,
} from "./focusBandMarkup";
import type { Input } from "../PairedContrast.schema";

/** Three rows at the longest schema-accepted Latin lengths. */
const LONG_LATIN_INPUT: Input = {
  ...DEFAULT_INPUT,
  alternatives: DEFAULT_INPUT.alternatives.map((item) => {
    return { ...item, label: "W".repeat(24) };
  }),
  criteria: Array.from({ length: 3 }, (_, index) => {
    return {
      id: `criterion-${index}`,
      label: "W".repeat(20),
      leftText: "W".repeat(34),
      rightText: "W".repeat(34),
    };
  }),
  focusCriterionId: "criterion-1",
  comparisonLabel: "W".repeat(48),
};

/** Widest symbol packing: classic wraps the values to four lines. */
const FOUR_LINE_VALUE = "@@@@@@@@ @@@@@@@@ @@@@@@@@ @@@@@@@";
const FOUR_LINE_INPUT: Input = {
  ...DEFAULT_INPUT,
  alternatives: DEFAULT_INPUT.alternatives.map((item) => {
    return { ...item, label: "@".repeat(24) };
  }),
  criteria: Array.from({ length: 3 }, (_, index) => {
    return {
      id: `criterion-${index}`,
      label: "@".repeat(20),
      leftText: FOUR_LINE_VALUE,
      rightText: FOUR_LINE_VALUE,
    };
  }),
  focusCriterionId: "criterion-1",
  comparisonLabel: "@".repeat(48),
};

/** Densest classic wrap: three-line CJK headings over four-line rows. */
const DENSEST_INPUT: Input = {
  ...FOUR_LINE_INPUT,
  alternatives: DEFAULT_INPUT.alternatives.map((item) => {
    return {
      ...item,
      label: `${"界".repeat(7)} ${"界".repeat(7)} ${"界".repeat(7)}`,
    };
  }),
};

test("the neutral band settles by f115 with no separate lower rule", () => {
  const opening = getBandFromMarkup(renderPairedContrast({ frame: 83 }));
  assert.equal(opening.strokeOpacity, 0);
  assert.equal(opening.fillOpacity, 0);
  const settled = [115, 150, 167].map((frame) => {
    return getBandFromMarkup(renderPairedContrast({ frame }));
  });
  settled.forEach((band) => {
    assert.deepEqual(band, settled[0]);
    assert.equal(band.strokeOpacity, 1);
    assert.equal(band.width, 848);
  });
  const markup = renderPairedContrast({ frame: 150 });
  const panel = markup.match(/<rect x="48" y="146"[^>]*>/);
  assert.ok(panel, "panel rect");
  assert.equal(
    settled[0].stroke,
    getAttributeFromTag({ tag: panel[0], name: "stroke" }),
  );
  assert.notEqual(settled[0].stroke, "#aabbcc");
  assert.notEqual(settled[0].fill, "#aabbcc");
  assert.equal(settled[0].strokeWidth, 2);
  assert.doesNotMatch(markup, /<line/);
});

test("band edges keep 12 units from own ink and clear neighbours", () => {
  const inputs = [
    DEFAULT_INPUT,
    ...Array.from({ length: 3 }, (_, index) => {
      return { ...LONG_LATIN_INPUT, focusCriterionId: `criterion-${index}` };
    }),
  ];
  inputs.forEach((input) => {
    [115, 150, 167].forEach((frame) => {
      const markup = renderPairedContrast({ frame, input });
      assertBandClearance({ markup, input });
    });
  });
});

test("four-line symbol rows keep 12 units on classic through the hold", () => {
  Array.from({ length: 3 }, (_, index) => {
    return { ...FOUR_LINE_INPUT, focusCriterionId: `criterion-${index}` };
  }).forEach((input) => {
    [115, 150, 167].forEach((frame) => {
      const markup = renderPairedContrast({ frame, input });
      assertBandClearance({ markup, input });
    });
  });
});

test("four-line symbol rows keep 12 units of measured studio ink", () => {
  ["figtree-studio", "inter-studio"].forEach((themeId) => {
    [115, 150].forEach((frame) => {
      const markup = drawStockThemed({
        request: { preset: "paired-contrast", input: FOUR_LINE_INPUT },
        frame,
        themeId,
      });
      const band = getBandFromMarkup(markup);
      const ink = getStudioInkFromMarkup({
        markup,
        input: FOUR_LINE_INPUT,
        themeId,
      });
      const innerTop = band.y + band.strokeWidth / 2;
      const innerBottom = band.y + band.height - band.strokeWidth / 2;
      assert.ok(
        ink.top - innerTop >= 12,
        `${themeId} top ${ink.top - innerTop}`,
      );
      assert.ok(
        innerBottom - ink.bottom >= 12,
        `${themeId} bottom ${innerBottom - ink.bottom}`,
      );
    });
  });
});

test("densest classic rows keep the measured maximum without overlap", () => {
  const markup = renderPairedContrast({ frame: 150, input: DENSEST_INPUT });
  const band = getBandFromMarkup(markup);
  const ownInk = getCriterionInkFromMarkup({
    markup,
    id: DENSEST_INPUT.focusCriterionId,
  });
  const topClear = ownInk.top - (band.y + band.strokeWidth / 2);
  const bottomClear =
    band.y + band.height - band.strokeWidth / 2 - ownInk.bottom;
  assert.ok(topClear >= 6.1 && topClear < 12, `top maximum ${topClear}`);
  assert.ok(
    bottomClear >= 6.8 && bottomClear < 12,
    `bottom maximum ${bottomClear}`,
  );
  DENSEST_INPUT.criteria.forEach(({ id }) => {
    if (id === DENSEST_INPUT.focusCriterionId) {
      return;
    }
    const ink = getCriterionInkFromMarkup({ markup, id });
    assert.ok(
      band.y + band.height < ink.top || band.y > ink.bottom,
      `band touches ${id}`,
    );
  });
});

test("every pair is fully visible by f83 at the slowest tempo", () => {
  const input = {
    ...DEFAULT_INPUT,
    criteria: [
      ...DEFAULT_INPUT.criteria,
      { id: "extra", label: "Extra", leftText: "Left", rightText: "Right" },
    ],
  };
  const markup = drawStockThemed({
    request: { preset: "paired-contrast", input },
    frame: 83,
    themeId: "figtree-studio",
    motion: { tempo: 0.8 },
  });
  const groups = [...markup.matchAll(/<g[^>]*data-criterion="([^"]+)"[^>]*>/g)];
  assert.equal(groups.length, 3);
  groups.forEach(([tag, id]) => {
    assert.equal(getAttributeFromTag({ tag, name: "opacity" }), "1", id);
  });
});

test("paired values share opacity, baseline, fill and size from f83", () => {
  const markup = renderPairedContrast({ frame: 83, input: LONG_LATIN_INPUT });
  LONG_LATIN_INPUT.criteria.forEach(({ id }) => {
    const group = getCriterionGroupFromMarkup({ markup, id });
    const opacity = group.match(/^data-criterion="[^"]+" opacity="([^"]+)"/);
    assert.ok(opacity, id);
    assert.equal(opacity[1], "1", id);
    const values = [...group.matchAll(/<text[^>]*font-size="18"[^>]*>/g)].map(
      ([tag]) => {
        return tag;
      },
    );
    assert.equal(values.length, 2, id);
    assert.equal(
      getAttributeFromTag({ tag: values[0], name: "fill" }),
      getAttributeFromTag({ tag: values[1], name: "fill" }),
      id,
    );
    assert.equal(
      getAttributeFromTag({ tag: values[0], name: "y" }),
      getAttributeFromTag({ tag: values[1], name: "y" }),
      id,
    );
  });
});

test("the footer holds its own slot at full opacity from f115", () => {
  [115, 150, 167].forEach((frame) => {
    const markup = renderPairedContrast({ frame });
    const match = markup.match(
      /<g opacity="([^"]+)" aria-label="Same task, different review">/,
    );
    assert.ok(match, "footer group");
    assert.equal(match[1], "1", `frame ${frame}`);
  });
  assert.match(renderPairedContrast({ frame: 150 }), /<text[^>]*\sy="578"/);
});

test("reader focus follows its ID after reorder with brackets off", () => {
  const input = {
    ...DEFAULT_INPUT,
    criteria: [...DEFAULT_INPUT.criteria].reverse(),
    focusCriterionId: "reader",
    showPairBrackets: false,
  };
  const markup = renderPairedContrast({ frame: 150, input });
  assert.doesNotMatch(markup, /data-pair-bracket=/);
  const band = getBandFromMarkup(markup);
  assert.equal(band.id, "reader");
  const readerInk = getCriterionInkFromMarkup({ markup, id: "reader" });
  const handoffInk = getCriterionInkFromMarkup({ markup, id: "handoff" });
  assert.ok(band.y < readerInk.top);
  assert.ok(band.y + band.height > readerInk.bottom);
  assert.ok(band.y > handoffInk.bottom, "band left the handoff row");
});

test("spaced wide rows keep band paint clear of neighbour brackets", () => {
  const spaced = textRegressionInputs.find(({ id }) => {
    return id === "attribute-spaced";
  });
  assert.ok(spaced, "attribute-spaced fixture");
  [spaced.input, { ...spaced.input, focusCriterionId: "reader" }].forEach(
    (input) => {
      assertBandClearance({
        markup: renderPairedContrast({ frame: 150, input }),
        input,
      });
    },
  );
});

test("the band is settled at f115 at the slowest tempo", () => {
  const markup = drawStockThemed({
    request: { preset: "paired-contrast", input: DEFAULT_INPUT },
    frame: 115,
    themeId: "figtree-studio",
    motion: { tempo: 0.8 },
  });
  const band = getBandFromMarkup(markup);
  assert.equal(band.width, 848);
  assert.equal(band.strokeOpacity, 1);
  assert.equal(band.fillOpacity, 0.08);
});

test("the footer is settled at f115 when the theme reveal runs long", () => {
  const markup = drawStockThemed({
    request: { preset: "paired-contrast", input: DEFAULT_INPUT },
    frame: 115,
    themeId: "figtree-studio",
    motion: { tempo: 0.8, reveal: { duration: 40 } },
  });
  const match = markup.match(
    /<g opacity="([^"]+)" aria-label="Same task, different review">/,
  );
  assert.ok(match, "footer group");
  assert.equal(match[1], "1");
});

test("a two-line footer caption still fits the canvas in preflight", () => {
  const theme = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "figtree-studio",
    patches: [
      {
        other: {
          video: {
            semantic: {
              text: { graphic: { data: { letterSpacing: 0.15 } } },
            },
          },
        },
      },
    ],
  });
  const report = getStockRequestTextFitReport({
    request: {
      preset: "paired-contrast",
      input: { ...DEFAULT_INPUT, comparisonLabel: `${"W".repeat(47)}g` },
    },
    theme,
  });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
});

test("catalogue copy no longer promises an underline", () => {
  assert.doesNotMatch(
    pairedContrastContract.metadata.description.message,
    /underline/,
  );
});

test("band and bracket paint stays clear at line weight 1.25", () => {
  const spaced = textRegressionInputs.find(({ id }) => {
    return id === "attribute-spaced";
  });
  assert.ok(spaced, "attribute-spaced fixture");
  [FOUR_LINE_INPUT, spaced.input].forEach((input) => {
    const markup = drawStockThemed({
      request: { preset: "paired-contrast", input },
      frame: 150,
      themeId: "classic",
      semantic: { stroke: { scale: 1.25 } },
    });
    assertBandClearance({ markup, input });
  });
});

test("painted clearance holds at line weight 2", () => {
  const markup = drawStockThemed({
    request: { preset: "paired-contrast", input: DEFAULT_INPUT },
    frame: 150,
    themeId: "classic",
    semantic: { stroke: { scale: 2 } },
  });
  assertBandClearance({ markup, input: DEFAULT_INPUT });
});

test("long latin rows render identically on backward seeks", () => {
  const frames = [0, 83, 115, 150, 179];
  const samples = frames.map((frame) => {
    return renderPairedContrast({ frame, input: LONG_LATIN_INPUT });
  });
  [...frames].reverse().forEach((frame) => {
    assert.equal(
      renderPairedContrast({ frame, input: LONG_LATIN_INPUT }),
      samples[frames.indexOf(frame)],
    );
  });
});
