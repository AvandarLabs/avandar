import assert from "node:assert/strict";
import test from "node:test";
import {
  makeStockTextExtremes,
  makeVideoThemeSourceFromStockThemeExtreme,
  STOCK_THEME_EXTREMES,
} from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { drawStock } from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { DEFAULT_INPUT, fixtures } from "../ExpiringLease.fixtures";
import { inputSchema } from "../ExpiringLease.schema";

const PRESET = "expiring-lease";
const ANTICIPATING = { easing: [0.25, -1, 0.75, 2] };
const THEMES = [
  ...["classic", "avandar", "figtree-studio", "inter-studio"].map((themeId) => {
    return { name: themeId, themeId, patches: [] };
  }),
  ...STOCK_THEME_EXTREMES,
  ...makeStockTextExtremes({ fontSizeSteps: ["xs"], textRoles: ["value"] }),
  ...[-0.1, 0.08].map((letterSpacing) => {
    return {
      name: `letter spacing ${letterSpacing}`,
      themeId: "classic",
      patches: [
        {
          other: {
            video: {
              semantic: { text: { graphic: { data: { letterSpacing } } } },
            },
          },
        },
      ],
    };
  }),
  {
    name: "heaviest lines",
    themeId: "classic",
    patches: [
      { other: { video: { semantic: { stroke: { default: 12, scale: 3 } } } } },
    ],
  },
  {
    name: "anticipating",
    themeId: "classic",
    patches: [
      {
        other: {
          video: {
            semantic: {
              motion: {
                travel: ANTICIPATING,
                entrance: ANTICIPATING,
                depart: ANTICIPATING,
                reveal: { ...ANTICIPATING, duration: 60 },
              },
            },
          },
        },
      },
    ],
  },
  {
    name: "zero tempo and stagger",
    themeId: "classic",
    patches: [
      {
        other: {
          video: { semantic: { motion: { tempo: 0, staggerScale: 0 } } },
        },
      },
    ],
  },
];

function _tokenY(markup: string): number {
  return Number(
    markup.match(/data-permission-token="single"[^>]* cy="([^"]*)"/u)?.[1],
  );
}

test("every theme preserves exclusive contact and exact return to the pool", () => {
  THEMES.forEach((extreme) => {
    const input = inputSchema.parse(fixtures[3].input);
    const source = makeVideoThemeSourceFromStockThemeExtreme({
      extreme,
      presetId: PRESET,
    });
    const draw = (frame: number) => {
      return drawStock({ preset: PRESET, input }, source, frame);
    };
    const grant = [21, 22, 29.25, 35.75, 36].map((frame) => {
      return _tokenY(draw(frame));
    });
    assert.equal(grant[0], 430, extreme.name);
    assert.equal(grant.at(-1), 270, extreme.name);
    grant.slice(1).forEach((value, index) => {
      return assert.ok(value < grant[index], extreme.name);
    });
    const returning = [108, 109, 122.5, 135.75, 136].map((frame) => {
      return _tokenY(draw(frame));
    });
    assert.equal(returning.at(-1), 430, extreme.name);
    returning.slice(1).forEach((value, index) => {
      return assert.ok(value > returning[index], extreme.name);
    });
    assert.doesNotMatch(
      draw(35.75),
      /data-socket-owner=|data-lifetime-segment=/u,
    );
    assert.match(draw(36), /data-socket-owner="editor-c"/u);
    assert.doesNotMatch(
      draw(108),
      /data-socket-owner=|data-lifetime-segment=/u,
    );
    assert.ok(!draw(135.75).includes(input.copy.unassigned));
    assert.ok(draw(136).includes(input.copy.unassigned));
    assert.equal(draw(138), draw(149), extreme.name);
  });
});

test("contact colors just the holder ring and expiry restores its neutral paint", () => {
  const input = inputSchema.parse(DEFAULT_INPUT);
  const source = makeVideoThemeSourceFromStockThemeExtreme({
    extreme: THEMES[0],
    presetId: PRESET,
  });
  const strokes = (frame: number) => {
    const markup = drawStock({ preset: PRESET, input }, source, frame);
    return [
      ...markup.matchAll(
        /data-socket="[^"]*"[^>]*><circle[^>]* stroke="([^"]+)" stroke-width="([^"]+)"/gu,
      ),
    ];
  };
  const empty = strokes(35);
  const active = strokes(36);
  const expired = strokes(108);
  assert.equal(active.length, input.participants.length);
  assert.notEqual(active[0][1], empty[0][1]);
  assert.ok(Number(active[0][2]) > 0);
  assert.deepEqual(
    active.slice(1).map((match) => {
      return match[1];
    }),
    empty.slice(1).map((match) => {
      return match[1];
    }),
  );
  assert.deepEqual(
    expired.map((match) => {
      return match[1];
    }),
    empty.map((match) => {
      return match[1];
    }),
  );
});

test("the neutral sockets and route are visible by the first departure", () => {
  const input = inputSchema.parse(DEFAULT_INPUT);
  const source = makeVideoThemeSourceFromStockThemeExtreme({
    extreme: THEMES[0],
    presetId: PRESET,
  });
  const at = (frame: number) => {
    return drawStock({ preset: PRESET, input }, source, frame);
  };
  const sockets = [...at(12).matchAll(/opacity="([^"]*)"><g data-socket=/gu)];
  assert.equal(sockets.length, input.participants.length);
  assert.ok(
    sockets.every(([, opacity]) => {
      return Number(opacity) > 0;
    }),
  );
  const route = at(22).match(
    /<path d="M180 270 L480 430"[^>]* opacity="([^"]*)"/u,
  );
  assert.ok(Number(route?.[1]) > 0);
});
