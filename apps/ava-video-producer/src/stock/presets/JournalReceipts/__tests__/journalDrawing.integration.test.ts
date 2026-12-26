/**
 * The order of the receipts, every pair of routes, and the drawing under
 * seeks, toggles and replaced theme values.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import { mountReportInDom } from "../../ReportPageBind/__tests__/mountReportInDom";
import { getJournalGeometryFromFrame } from "../getJournalGeometryFromFrame";
import { TICKET } from "../getNotchedPath";
import { getTicketCenterFromFrame } from "../getTicketCenterFromFrame";
import { getDepartures } from "../journalTimingHelpers";
import {
  getBox,
  getMotion,
  INPUTS,
  makeElement,
  readFrame,
  testUnderEveryTheme,
} from "./journalStage";
import type { Input } from "../JournalReceipts.schema";

const FRAMES = [0, 12, 36, 40, 48, 60, 64.25, 75, 82, 92, 128, 150, 179];
const DIRECTIONS = ["horizontal", "vertical"] as const;
/** Two lines and the furthest a hand-drawn one strays on either ticket. */
const LINES = 3;

test("seeking in any order draws the same as starting there", async (context) => {
  const mounted = mountReportInDom(context);
  const orders = [FRAMES, [...FRAMES].reverse(), [82, 12, 150, 64.25, 36, 60]];
  for (const input of Object.values(INPUTS)) {
    for (const frame of orders.flat()) {
      const element = makeElement({ frame, input });
      assert.equal(
        await mounted.draw(element),
        await mounted.drawFresh(element),
        `f${frame}`,
      );
    }
  }
});

test("the theme's stagger spreads receipts but keeps each departure apart", () => {
  const getSteps = (themeName: string): number[] => {
    const motion = getMotion(themeName);
    return [1, 2, 3, 5].map((numReceipts) => {
      const departures = getDepartures({ numReceipts, motion });
      assert.equal(departures[0], 60);
      assert.ok(departures.at(-1)! <= 100);
      return (departures[1] ?? 60) - 60;
    });
  };
  assert.deepEqual(getSteps("classic"), [0, 10, 10, 10]);
  assert.deepEqual(getSteps("together-stagger"), [0, 10, 10, 10]);
  assert.deepEqual(getSteps("tempo-0-together"), [0, 10, 10, 10]);
  assert.deepEqual(getSteps("wide-stagger"), [0, 30, 20, 10]);
});

type Pair = { earlier: number; later: number };

/** Every two different notes that receipts next to each other may name. */
const PAIRS: Pair[] = Array.from({ length: 25 }, (_, index) => {
  return { earlier: Math.floor(index / 5), later: index % 5 };
}).filter(({ earlier, later }) => {
  return earlier !== later;
});

testUnderEveryTheme("no two routes bring receipts together", (themeName) => {
  const motion = getMotion(themeName);
  DIRECTIONS.forEach((direction) => {
    const getCenter = (options: {
      frame: number;
      index: number;
      entry: number;
    }) => {
      const { frame, index, entry } = options;
      const note = getJournalGeometryFromFrame({
        index: entry,
        frame,
        direction,
        motion,
      });
      const departAt = 60 + index * 10;
      return getTicketCenterFromFrame({
        ...{ frame, departAt, direction, note, motion },
      });
    };
    PAIRS.forEach(({ earlier, later }) => {
      [0, 1].forEach((first) => {
        Array.from({ length: 41 }, (_, step) => {
          const frame = 70 + first * 10 + step / 4;
          const from = getCenter({ frame, index: first, entry: earlier });
          const to = getCenter({ frame, index: first + 1, entry: later });
          const gap = Math.max(
            Math.abs(from.x - to.x) - TICKET.width,
            Math.abs(from.y - to.y) - TICKET.height,
          );
          assert.ok(
            gap > LINES,
            `${direction} ${earlier} then ${later} f${frame}: ${gap}`,
          );
        });
      });
    });
  });
});

test("switching words off or identities off changes neither notes nor receipts", () => {
  DIRECTIONS.forEach((foldDirection) => {
    [true, false].forEach((showIdentifiers) => {
      [true, false].forEach((showLabels) => {
        const read = ({
          frame,
          input,
        }: Readonly<{ frame: number; input: Input }>) => {
          const { receipts, notes, rises, texts } = readFrame({ frame, input });
          const shapes = [...receipts, ...notes.values()].map((ink) => {
            return ink.length > 0 ? getBox(ink) : undefined;
          });
          return { picture: { shapes, rises }, texts };
        };
        const base = { ...INPUTS.default, foldDirection };
        const input = { ...base, showIdentifiers, showLabels };
        [30, 52, 70, 82, 95, 128].forEach((frame) => {
          const { picture, texts } = read({ frame, input });
          assert.deepEqual(
            picture,
            read({ frame, input: base }).picture,
            `f${frame}`,
          );
          assert.equal(texts.length > 0, showLabels);
        });
      });
    });
  });
});

DIRECTIONS.forEach((foldDirection) => {
  test(`a ${foldDirection} journal at work keeps no value of Classic`, () => {
    assertFollowsSentinelTheme({
      request: {
        preset: "journal-receipts",
        schemaVersion: 1,
        input: { ...INPUTS.default, foldDirection },
      },
      frames: [30, 50, 70, 84, 128],
      marks: ["data-receipt=", "data-pocket-emptied"],
    });
  });
});
