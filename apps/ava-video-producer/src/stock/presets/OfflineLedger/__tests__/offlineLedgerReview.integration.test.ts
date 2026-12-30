import assert from "node:assert/strict";
import test from "node:test";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { STOCK_THEME_EXTREMES } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { fixtures } from "../OfflineLedger.fixtures";
import {
  BUILT_IN_EXTREMES,
  countMatches,
  getEmphasisBounds,
  getEmphasisOpacity,
  getEntryOpacity,
  isMarkConfirmed,
  makeLedgerElement,
  renderLedger,
  VISIBLE_OPACITY,
  WILDEST_EXTREME,
  ZERO_PRESS_EXTREME,
  type LedgerRenderOptions,
} from "./ledgerMarkup";
import type { StockThemeExtreme } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import type { Input } from "../OfflineLedger.schema";

function _assertWriteCue({
  extreme,
  input,
  id,
  at,
}: Readonly<{
  extreme: StockThemeExtreme;
  input?: Input;
  id: string;
  at: number;
}>): void {
  assert.equal(
    getEntryOpacity({
      markup: renderLedger({ frame: at - 0.25, input, extreme }),
      id,
    }),
    0,
    `${extreme.name}: no ink for ${id} at f${at - 0.25}`,
  );
  const atCue = getEntryOpacity({
    markup: renderLedger({ frame: at, input, extreme }),
    id,
  });
  assert.ok(
    atCue >= VISIBLE_OPACITY,
    `${extreme.name}: ink for ${id} painted at f${at}: ${atCue}`,
  );
  assert.ok(
    getEntryOpacity({
      markup: renderLedger({ frame: at + 0.25, input, extreme }),
      id,
    }) >= VISIBLE_OPACITY,
    `${extreme.name}: ink for ${id} painted at f${at + 0.25}`,
  );
}

test("each write cue is painted on its frame at quarter frames on the built-in themes", () => {
  const dense = fixtures.find(({ id }) => {
    return id === "dense";
  })!.input;
  BUILT_IN_EXTREMES.forEach((extreme) => {
    [
      { id: "note-a", at: 44 },
      { id: "note-b", at: 60 },
      { id: "note-c", at: 76 },
    ].forEach(({ id, at }) => {
      _assertWriteCue({ extreme, id, at });
    });
    _assertWriteCue({
      extreme,
      input: dense,
      id: dense.entries[3].id,
      at: 92,
    });
    assert.equal(
      countMatches({
        markup: renderLedger({ frame: 102, input: dense, extreme }),
        pattern: /data-local-impression=/g,
      }),
      3,
      `${extreme.name}: dense impressions before f103`,
    );
    assert.equal(
      countMatches({
        markup: renderLedger({ frame: 103, input: dense, extreme }),
        pattern: /data-local-impression=/g,
      }),
      4,
      `${extreme.name}: dense fourth impression at f103`,
    );
  });
});

test("group emphasis is painted from f112 and gone after its window", () => {
  BUILT_IN_EXTREMES.forEach((extreme) => {
    assert.equal(
      getEmphasisOpacity(renderLedger({ frame: 111.75, extreme })),
      0,
      `${extreme.name}: no emphasis at f111.75`,
    );
    const at112 = getEmphasisOpacity(renderLedger({ frame: 112, extreme }));
    assert.ok(
      at112 >= VISIBLE_OPACITY,
      `${extreme.name}: emphasis painted at f112: ${at112}`,
    );
    assert.ok(
      getEmphasisOpacity(renderLedger({ frame: 112.25, extreme })) >=
        VISIBLE_OPACITY,
      `${extreme.name}: emphasis painted at f112.25`,
    );
    assert.equal(
      getEmphasisOpacity(renderLedger({ frame: 120, extreme })),
      0,
      `${extreme.name}: no emphasis at f120`,
    );
  });
});

test("zero press still confirms the row one frame before its impression", () => {
  [BUILT_IN_EXTREMES[0], ZERO_PRESS_EXTREME].forEach((extreme) => {
    [0, 1, 2].forEach((index) => {
      const confirm = 54 + index * 16;
      const atConfirm = renderLedger({ frame: confirm, extreme });
      assert.equal(
        isMarkConfirmed({ markup: atConfirm, index }),
        true,
        `${extreme.name}: mark ${index} confirmed at f${confirm}`,
      );
      assert.equal(
        countMatches({
          markup: atConfirm,
          pattern: /data-local-impression=/g,
        }),
        index,
        `${extreme.name}: no impression yet at f${confirm}`,
      );
      assert.equal(
        countMatches({
          markup: renderLedger({ frame: confirm + 0.25, extreme }),
          pattern: /data-local-impression=/g,
        }),
        index,
        `${extreme.name}: no impression at f${confirm + 0.25}`,
      );
      assert.equal(
        countMatches({
          markup: renderLedger({ frame: confirm + 1, extreme }),
          pattern: /data-local-impression=/g,
        }),
        index + 1,
        `${extreme.name}: impression at f${confirm + 1}`,
      );
    });
  });
});

test("wildest lines keep the drawer emphasis inside the stage with a themed stroke", () => {
  [112, 112.25, 116, 116.25, 119].forEach((frame) => {
    const bounds = getEmphasisBounds(
      renderLedger({ frame, extreme: WILDEST_EXTREME }),
    );
    assert.ok(
      bounds.left >= 0 && bounds.right <= 960 && bounds.top >= 0,
      `f${frame}: emphasis ${bounds.left}..${bounds.right}`,
    );
    assert.ok(
      bounds.bottom <= 600,
      `f${frame}: emphasis leaves the stage at y${bounds.bottom}`,
    );
    assert.ok(
      bounds.top >= 434 - 16 && bounds.bottom <= 482 + 16,
      `f${frame}: emphasis y ${bounds.top}..${bounds.bottom}`,
    );
  });
  const classicWidth = getEmphasisBounds(
    renderLedger({ frame: 116 }),
  ).strokeWidth;
  const heavy = STOCK_THEME_EXTREMES.find(({ name }) => {
    return name === "heavy-lines";
  })!;
  const heavyWidth = getEmphasisBounds(
    renderLedger({ frame: 116, extreme: heavy }),
  ).strokeWidth;
  assert.ok(
    heavyWidth > classicWidth,
    `emphasis stroke follows the theme: ${classicWidth} to ${heavyWidth}`,
  );
});

type SeekCase = {
  name: string;
  options: Omit<LedgerRenderOptions, "frame">;
  frames: number[];
  read: (markup: string) => unknown;
};

function _getSeekCases(): SeekCase[] {
  return [
    {
      name: "write and emphasis cues",
      options: {},
      frames: [150, 43.75, 44, 112, 44.25, 120, 111.75, 92],
      read: (markup) => {
        return [
          getEntryOpacity({ markup, id: "note-a" }),
          getEmphasisOpacity(markup),
          countMatches({
            markup,
            pattern: /data-local-impression=/g,
          }),
        ];
      },
    },
    {
      name: "zero press order",
      options: { extreme: ZERO_PRESS_EXTREME },
      frames: [55, 54, 54.25, 87, 86],
      read: (markup) => {
        return [
          isMarkConfirmed({ markup, index: 0 }),
          countMatches({
            markup,
            pattern: /data-local-impression=/g,
          }),
        ];
      },
    },
    {
      name: "wildest emphasis",
      options: { extreme: WILDEST_EXTREME },
      frames: [116, 112, 150, 116.25],
      read: (markup) => {
        return getEmphasisBounds(markup);
      },
    },
  ];
}

function _getDenseSeekCase(dense: Input): SeekCase {
  return {
    name: "dense fourth entry",
    options: { input: dense },
    frames: [103, 91.75, 92, 102],
    read: (markup) => {
      return [
        getEntryOpacity({ markup, id: dense.entries[3].id }),
        countMatches({
          markup,
          pattern: /data-local-impression=/g,
        }),
      ];
    },
  };
}

test("mounted seeks paint the same ledger cues as fresh draws at quarter frames", async (context) => {
  const tree = mountInDom(context);
  const dense = fixtures.find(({ id }) => {
    return id === "dense";
  })!.input;
  const cases = [..._getSeekCases(), _getDenseSeekCase(dense)];
  for (const { name, options, frames, read } of cases) {
    for (const frame of frames) {
      const element = makeLedgerElement({ ...options, frame });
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
