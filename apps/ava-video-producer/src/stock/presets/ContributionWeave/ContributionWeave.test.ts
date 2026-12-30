import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { registerStockPresetAssertions } from "../../../../tests/helpers/registerStockPresetAssertions";
import { SvgAttributes } from "../../../../tests/helpers/SvgAttributes";
import { getStockRequestTextFitReport } from "../../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { StockGraphic } from "../../StockGraphic/StockGraphic";
import { ContributionWeave } from "./ContributionWeave";
import { contributionWeaveContract } from "./ContributionWeave.contract";
import { DEFAULT_INPUT, fixtures } from "./ContributionWeave.fixtures";
import { inputSchema, type Input } from "./ContributionWeave.schema";

test("weave example caption overflow fails preflight and direct drawing", () => {
  const request = {
    preset: "contribution-weave",
    input: {
      ...DEFAULT_INPUT,
      copy: { ...DEFAULT_INPUT.copy, example: "W".repeat(34) },
    },
  } as const;
  const theme = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "figtree-studio",
    patches: [
      {
        other: {
          video: {
            semantic: {
              text: {
                graphic: { data: { lineHeight: 3, letterSpacing: 1.8 } },
              },
            },
          },
        },
      },
    ],
  });
  const report = getStockRequestTextFitReport({ request, theme });
  assert.ok(
    report.issues.some(({ slotId, reason }) => {
      return slotId === "copy.example" && reason === "height-overflow";
    }),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source: VideoThemeSnapshots.toSource({
          snapshot: theme,
          overrideIds: [],
        }),
        element: "none",
        children: createElement(StockGraphic, { ...request, frame: 150 }),
      }),
    );
  }, /copy\.example.*height-overflow/u);
});

function _assertFragmentReferencesResolveOnce({
  markup,
  fragmentIds,
}: Readonly<{
  markup: ReturnType<typeof renderToStaticMarkup>;
  fragmentIds: readonly string[];
}>): void {
  [...markup.matchAll(/url\(#([^)]+)\)/g)].forEach(([, reference]) => {
    return assert.equal(
      fragmentIds.filter((id) => {
        return id === reference;
      }).length,
      1,
    );
  });
}

function _render({
  frame,
  input = DEFAULT_INPUT,
}: Readonly<{ frame: number; input?: Input }>): string {
  return renderToStaticMarkup(
    createElement(
      "svg",
      { viewBox: "0 0 960 600" },
      createElement(ContributionWeave, {
        frame,
        input,
        accent: "#9fefca",
        id: "test",
      }),
    ),
  );
}
function _getVisibleTextsFromInput({
  input,
}: Readonly<{ input: Input }>): string[] {
  return input.showLabels
    ? [...input.warp, ...input.weft]
        .map(prop("label"))
        .concat(Object.values(input.copy))
    : [];
}
registerStockPresetAssertions({
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  contract: contributionWeaveContract,
  render: _render,
  excludedTextFields: ["id", "pattern", "weaveStart"],
  getVisibleTexts: _getVisibleTextsFromInput,
  invalidInputs: [
    {},
    { ...DEFAULT_INPUT, extra: true },
    { ...DEFAULT_INPUT, warp: [] },
    {
      ...DEFAULT_INPUT,
      weft: [
        { ...DEFAULT_INPUT.weft[0], id: DEFAULT_INPUT.warp[0].id },
        DEFAULT_INPUT.weft[1],
      ],
    },
    {
      ...DEFAULT_INPUT,
      weft: [
        { ...DEFAULT_INPUT.weft[0], pattern: "unknown" },
        DEFAULT_INPUT.weft[1],
      ],
    },
    {
      ...DEFAULT_INPUT,
      copy: { ...DEFAULT_INPUT.copy, result: "W".repeat(35) },
    },
  ],
});
function _getMarkedElementsFromMarkup({
  markup,
  field,
}: {
  markup: string;
  field: string;
}): string[] {
  return (markup.match(/<[^>]+>/g) ?? []).filter((element) => {
    return element.includes(`data-${field}=`);
  });
}
test("every contributor retains one identifiable end through the completed fabric", () => {
  const input = fixtures[2].input;
  const ends = _getMarkedElementsFromMarkup({
    markup: _render({ frame: 150, input: input }),
    field: "contributor-end",
  });
  assert.equal(ends.length, 6);
  [...input.warp, ...input.weft].forEach(({ id }) => {
    return assert.equal(
      ends.filter((element) => {
        return element.includes(`data-contributor-end="${id}"`);
      }).length,
      1,
    );
  });
  assert.equal(
    _getMarkedElementsFromMarkup({
      markup: _render({
        frame: 150,
        input: { ...input, showContributorEnds: false },
      }),
      field: "contributor-end",
    }).length,
    0,
  );
});
test("alternating crossing patches change their visible owner when weaveStart reverses", () => {
  const over = _getMarkedElementsFromMarkup({
    markup: _render({ frame: 150 }),
    field: "crossing",
  });
  const under = _getMarkedElementsFromMarkup({
    markup: _render({
      frame: 150,
      input: { ...DEFAULT_INPUT, weaveStart: "under-first" },
    }),
    field: "crossing",
  });
  assert.equal(over.length, 4);
  ["words", "facts", "structure", "layout"].forEach((owner, index) => {
    return assert.ok(over[index].includes(`data-over="${owner}"`));
  });
  ["structure", "words", "layout", "facts"].forEach((owner, index) => {
    return assert.ok(under[index].includes(`data-over="${owner}"`));
  });
  assert.notEqual(
    over[0].match(/fill="([^"]+)"/)?.[1],
    under[0].match(/fill="([^"]+)"/)?.[1],
  );
});
test("each dense shuttle sweeps once after the previous contribution with bounded travel", () => {
  const width = (attributes: string) => {
    return SvgAttributes.getNumberFromMarkup({ attributes, name: "width" });
  };
  const input = fixtures[2].input;
  [12, 14, 16, 36, 60, 84, 108, 150, 166].forEach((frame) => {
    const bands = _getMarkedElementsFromMarkup({
      markup: _render({ frame: frame, input: input }),
      field: "weft-band",
    });
    assert.equal(bands.length, 3);
    bands.forEach((element) => {
      assert.equal(
        SvgAttributes.getNumberFromMarkup({ attributes: element, name: "x" }),
        330,
      );
      assert.ok(width(element) >= 0 && width(element) <= 530);
    });
  });
  const midway = _getMarkedElementsFromMarkup({
    markup: _render({ frame: 60, input: input }),
    field: "weft-band",
  });
  assert.deepEqual(midway.map(width), [530, 0, 0]);
});

test("warp tension precedes every shuttle while hidden labels preserve the fabric", () => {
  const setup = _getMarkedElementsFromMarkup({
    markup: _render({ frame: 12 }),
    field: "warp-band",
  });
  assert.equal(
    SvgAttributes.getNumberFromMarkup({
      attributes: setup[0],
      name: "data-height",
    }),
    0,
  );
  assert.equal(
    SvgAttributes.getNumberFromMarkup({
      attributes: setup[1],
      name: "data-height",
    }),
    0,
  );
  _getMarkedElementsFromMarkup({
    markup: _render({ frame: 36 }),
    field: "warp-band",
  }).forEach((element) => {
    return assert.equal(
      SvgAttributes.getNumberFromMarkup({
        attributes: element,
        name: "data-height",
      }),
      300,
    );
  });
  const hidden = _render({
    frame: 150,
    input: { ...DEFAULT_INPUT, showLabels: false },
  });
  assert.doesNotMatch(hidden, /aria-label=/);
  assert.equal(
    _getMarkedElementsFromMarkup({ markup: hidden, field: "crossing" }).length,
    4,
  );
});

test("unequal axis counts preserve exactly their supplied bands and crossings", () => {
  [
    { ...fixtures[2].input, warp: fixtures[2].input.warp.slice(0, 2) },
    { ...fixtures[2].input, weft: fixtures[2].input.weft.slice(0, 2) },
  ].forEach((input) => {
    assert.deepEqual(inputSchema.parse(input), input);
    const markup = _render({ frame: 150, input: input });
    assert.equal(
      _getMarkedElementsFromMarkup({ markup, field: "contributor-end" }).length,
      5,
    );
    assert.equal(
      _getMarkedElementsFromMarkup({ markup, field: "crossing" }).length,
      6,
    );
  });
});

test("two render namespaces retain valid unique fragments with empty and Unicode authored IDs", () => {
  const input = inputSchema.parse({
    ...DEFAULT_INPUT,
    warp: [
      { ...DEFAULT_INPUT.warp[0], id: "" },
      { ...DEFAULT_INPUT.warp[1], id: "space Ω" },
    ],
    weft: [
      { ...DEFAULT_INPUT.weft[0], id: "字 phrase" },
      { ...DEFAULT_INPUT.weft[1], id: "👩‍🔬" },
    ],
  });
  const markup = renderToStaticMarkup(
    createElement(
      "svg",
      {},
      ...["instance-a", "instance-b"].map((id) => {
        return createElement(ContributionWeave, {
          key: id,
          id,
          input,
          frame: 150,
          accent: "#9fefca",
        });
      }),
    ),
  );
  const fragmentIds = [...markup.matchAll(/\sid="([^"]+)"/g)].map((match) => {
    return match[1];
  });
  assert.equal(fragmentIds.length, 12);
  assert.equal(new Set(fragmentIds).size, 12);
  fragmentIds.forEach((id) => {
    return assert.match(id, /^instance-[ab]-(band|shuttle)-\d$/);
  });
  _assertFragmentReferencesResolveOnce({ markup, fragmentIds });
  ["", "space Ω", "字 phrase", "👩‍🔬"].forEach((id) => {
    return assert.ok(markup.includes(`data-contributor-end="${id}"`));
  });
});

test("the example precedes the result, which enters at f112", () => {
  const before = _render({ frame: 111 });
  assert.ok(before.includes(DEFAULT_INPUT.copy.example));
  assert.ok(!before.includes(DEFAULT_INPUT.copy.result));
  assert.ok(_render({ frame: 112 }).includes(DEFAULT_INPUT.copy.result));
  assert.equal(_render({ frame: 124 }), _render({ frame: 165 }));
});

test("identical translucent bands retain alternating edges in both parities", () => {
  const fill = "#7992ad40";
  const source = VideoThemeSnapshots.toSource({
    snapshot: VideoThemeSnapshots.fromLibrary({
      library: BUILT_IN_VIDEO_THEMES,
      themeId: "classic",
      patches: [
        {
          other: {
            video: {
              semantic: {
                color: { accent: fill, accentAlt: fill, highlight: fill },
              },
            },
          },
        },
      ],
    }),
    overrideIds: [],
  });
  [DEFAULT_INPUT, fixtures[2].input].forEach((fixture) => {
    (["over-first", "under-first"] as const).forEach((weaveStart) => {
      const solid = (band: Input["warp"][number]) => {
        return { ...band, pattern: "solid" as const };
      };
      const input = inputSchema.parse({
        ...fixture,
        weaveStart,
        warp: fixture.warp.map(solid),
        weft: fixture.weft.map(solid),
        showContributorEnds: false,
        showLabels: false,
      });
      const render = (frame: number) => {
        return renderToStaticMarkup(
          createElement(VideoThemeProvider, {
            source,
            element: "none",
            children: createElement(StockGraphic, {
              preset: "contribution-weave",
              input,
              frame,
            }),
          }),
        );
      };
      const markup = render(150);
      assert.equal(markup, render(165));
      const owners = [...markup.matchAll(/data-top-edges="([^"]+)"/gu)];
      assert.equal(owners.length, input.warp.length * input.weft.length);
      owners.forEach(([, owner], index) => {
        const row = Math.floor(index / input.warp.length);
        const column = index % input.warp.length;
        const weftOver =
          (row + column) % 2 === Number(weaveStart === "under-first");
        assert.equal(owner, weftOver ? "weft" : "warp");
      });
      assert.equal(
        (markup.match(/<pattern [^>]+>/gu) ?? []).length,
        (markup.match(/<pattern [^>]+><rect [^>]+fill="#7992ad40"/gu) ?? [])
          .length,
      );
    });
  });
});
