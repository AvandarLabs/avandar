import assert from "node:assert/strict";
import { prop } from "@avandar/utils";
import {
  getDistance,
  getUnion,
  isInside,
  isOverlapping,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  isEmphasis,
  type CustodyFrame,
  type CustodyText,
} from "./custodyStage";
import type { Input } from "../ColdChainCustody.schema";

/** The middle of each stop's column. */
export const PORTS = [280, 510, 740];

/** One drawn frame, what it was drawn from and how a failure names it. */
export type Scene = {
  frame: number;
  drawn: CustodyFrame;
  input: Input;
  name: string;
};

/** The frames on which the outlines around open facts are on screen. */
const OUTLINED = { from: 124, to: 132 };
const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };
/** The least free space around the facts of a row. */
const FACTS_CLEARANCE = 4;
/** The same toward the rail and the container above them. */
const OWN_ROW_CLEARANCE = 2;
/** The least free space between two neighboring headings. */
const HEADING_CLEARANCE = 6;
/**
 * The least free space on both sides of an outline around open facts, and
 * between the border of a band and the container or the words in it.
 */
const LINE_CLEARANCE = 0.35;
/**
 * How far plain letters, digits and "@" reach from their baselines at most, as
 * shares of the type size. Measured in Arial, Figtree and Inter.
 */
const LETTERS = { only: /^[A-Za-z0-9@ ]+$/, above: 0.77, below: 0.22 };

/** The box around one container's band. */
export function getBand({
  drawn,
  crateId,
}: Readonly<{ drawn: CustodyFrame; crateId: string }>): Box {
  const band = getUnion(
    drawn.ink.filter(({ data }) => {
      return data["data-row-band"] === crateId;
    }),
  );
  assert.ok(band, `Container ${crateId} has no band`);
  return band;
}

function _getRowTexts({
  drawn,
  crate,
  row,
}: Readonly<{
  drawn: CustodyFrame;
  crate: Input["crates"][number];
  row: number;
}>): CustodyText[] {
  const { y } = drawn.containers[row];
  return drawn.texts.filter(({ label, top, bottom }) => {
    const isOwn = label === crate.id || label === crate.label;
    return isOwn && top < y + 36 && bottom > y - 16;
  });
}

/** One stop's facts of one container, and where they belong. */
type FactsPlace = {
  drawn: CustodyFrame;
  input: Input;
  facts: Box;
  crateId: string;
  row: number;
  /** Names the facts in a failure. */
  place: string;
};

/** Nearest to their own container, under their stop and on their band. */
function _assertFactsBelong({
  drawn,
  input,
  facts,
  crateId,
  row,
  place,
  stopId,
}: Readonly<FactsPlace & { stopId: string }>): void {
  const lanes = drawn.containers.map(prop("y"));
  const center = (facts.top + facts.bottom) / 2;
  const nearest = lanes.reduce((best, y, lane) => {
    return Math.abs(center - y) < Math.abs(center - lanes[best]) ? lane : best;
  }, 0);
  assert.equal(nearest, row, `${place} are nearest to ${nearest}`);
  if (input.showMonitoring) {
    const port = PORTS[input.stops.map(prop("id")).indexOf(stopId)];
    const middle = (facts.left + facts.right) / 2;
    assert.ok(Math.abs(middle - port) <= 1, `${place} stand at ${middle}`);
  }
  const band = getBand({ drawn, crateId });
  assert.ok(isInside(facts, band), `${place} leave their band`);
}

/** The space a piece of ink has to leave around the facts of one row. */
function _getLeastGap({
  piece,
  crateId,
}: Readonly<{ piece: Ink; crateId: string }>): number {
  const { data } = piece;
  if (data["data-container"] !== crateId) {
    return FACTS_CLEARANCE;
  }
  const isAbove = "data-rail" in data || "data-moving-container" in data;
  return isAbove ? OWN_ROW_CLEARANCE : 0;
}

function _assertFactsStandFree({
  drawn,
  facts,
  crateId,
  place,
}: Readonly<FactsPlace>): void {
  drawn.ink.forEach((piece) => {
    const least = _getLeastGap({ piece, crateId });
    const gap = getDistance(facts, piece);
    if (!(gap >= least - 1e-6)) {
      assert.fail(`${place}: ${gap} to ${JSON.stringify(piece.data)}`);
    }
  });
  drawn.texts.forEach((text) => {
    const gap = getDistance(facts, text);
    assert.ok(gap >= FACTS_CLEARANCE, `${place}: ${gap} to ${text.label}`);
  });
}

/** Every fact keeps to its own row, with free space all around. */
export function assertFactsKeepTheirRow({
  drawn,
  input,
  name,
}: Readonly<Scene>): void {
  drawn.facts.forEach(({ crateId, stopId, ink }) => {
    const row = input.crates.map(prop("id")).indexOf(crateId);
    const options = {
      ...{ drawn, input, crateId, row },
      facts: getUnion(ink)!,
      place: `${name}: facts of ${row} at ${stopId}`,
    };
    _assertFactsBelong({ ...options, stopId });
    _assertFactsStandFree(options);
  });
}

/** No word leaves the picture or meets a line, a mark or another word. */
export function assertWordsStandFree({ drawn, name }: Readonly<Scene>): void {
  drawn.texts.forEach((text, index) => {
    assert.ok(isInside(text, STAGE), `${name}: ${text.label} off stage`);
    drawn.texts.slice(index + 1).forEach((other) => {
      assert.ok(
        !isOverlapping(text, other),
        `${name}: ${text.label} on ${other.label}`,
      );
    });
    drawn.ink.forEach((piece) => {
      const isGround = "data-row-band" in piece.data;
      if (!isGround && isOverlapping(text, piece)) {
        assert.fail(`${name}: ${text.label} on ${JSON.stringify(piece.data)}`);
      }
    });
  });
  drawn.ink.forEach((piece) => {
    if (!isInside(piece, STAGE)) {
      assert.fail(`${name}: ${JSON.stringify(piece)} off stage`);
    }
  });
}

/** Whether ink is the border of a band, and not the ground inside it. */
function _isBorder({ data, left, top, right, bottom }: Readonly<Ink>): boolean {
  return "data-row-band" in data && Math.min(right - left, bottom - top) <= 8;
}

/** A text's box, no larger than its letters if it has nothing else in it. */
function _getLetterBox(text: CustodyText): Box {
  if (!LETTERS.only.test(text.label)) {
    return text;
  }
  const last = text.lines[text.lines.length - 1];
  const { baselineY = text.y, fontSize = 0 } = last;
  return {
    ...text,
    top: Math.max(text.top, text.baselineY - LETTERS.above * fontSize),
    bottom: Math.min(text.bottom, baselineY + LETTERS.below * fontSize),
  };
}

/** A name and an ID stay in their band, clear of the borders of all bands. */
function _assertWordsStandInTheirBand({
  scene: { drawn, input, name },
  row,
  band,
}: Readonly<{ scene: Scene; row: number; band: Box }>): void {
  const crate = input.crates[row];
  const texts = _getRowTexts({ drawn, crate, row });
  assert.ok(
    texts.some(({ label }) => {
      return label === crate.label;
    }),
    `${name}: ${crate.label} is not drawn`,
  );
  const borders = drawn.ink.filter(_isBorder);
  texts.forEach((text) => {
    const letters = _getLetterBox(text);
    assert.ok(isInside(letters, band), `${name}: ${text.label} leaves`);
    borders.forEach((border) => {
      const gap = getDistance(letters, border);
      const found = `${name}: ${text.label} ${gap} to a border`;
      assert.ok(gap >= LINE_CLEARANCE, found);
    });
  });
}

/** Bands stand apart, each around its container, its name and its ID. */
export function assertRowsHoldTheirParts(scene: Readonly<Scene>): void {
  const { drawn, input, name } = scene;
  const bands = input.crates.map(({ id }) => {
    return getBand({ drawn, crateId: id });
  });
  bands.slice(1).forEach((band, index) => {
    assert.ok(!isOverlapping(band, bands[index]), `${name}: ${index}`);
  });
  drawn.containers.forEach(({ id, y }, row) => {
    const { top, bottom } = bands[row];
    assert.ok(top <= y - 13 && bottom >= y + 13, `${name}: row ${row}`);
    const container = getUnion(
      drawn.ink.filter(({ data }) => {
        return data["data-moving-container"] === id;
      }),
    )!;
    assert.ok(isInside(container, bands[row]), `${name}: ${row} leaves`);
    drawn.ink.filter(_isBorder).forEach((border) => {
      const gap = getDistance(container, border);
      assert.ok(gap >= LINE_CLEARANCE, `${name}: ${row} ${gap} to a border`);
    });
    _assertWordsStandInTheirBand({ scene, row, band: bands[row] });
  });
}

/** Headings and their glyphs stand over their columns, clear of each other. */
export function assertHeadingsStandOverStops({
  drawn,
  input,
  name,
}: Readonly<Scene>): void {
  const headings = input.stops.map(({ id, label }, stop) => {
    const port = PORTS[stop];
    const named = drawn.texts.find(({ label: words, bottom, left, right }) => {
      return words === label && bottom < 150 && left < port && right > port;
    });
    assert.ok(named, `${name}: no heading over stop ${stop}`);
    const middle = (named.left + named.right) / 2;
    assert.ok(Math.abs(middle - port) <= 1, `${name}: ${middle}`);
    const glyph = getUnion(
      drawn.ink.filter(({ data }) => {
        return data["data-stop-glyph"] === id;
      }),
    );
    assert.ok(glyph, `${name}: no glyph at ${stop}`);
    const center = (glyph.left + glyph.right) / 2;
    assert.ok(Math.abs(center - port) <= 1, `${name}: ${center}`);
    assert.ok(!isOverlapping(glyph, named), `${name}: glyph on its name`);
    assert.ok(named.top - glyph.bottom <= 12, `${name}: glyph far away`);
    return named;
  });
  headings.slice(1).forEach(({ left }, index) => {
    const gap = left - headings[index].right;
    assert.ok(gap >= HEADING_CLEARANCE, `${name}: headings ${gap} apart`);
  });
}

/** What a row draws that is neither its ground nor an outline itself. */
function _getOutlineNeighbors(drawn: CustodyFrame): Box[] {
  const pieces = drawn.ink.filter((piece) => {
    // Of a band, only its border: the outlines stand on the rest of it.
    const isGround = "data-row-band" in piece.data && !_isBorder(piece);
    return !isGround && !isEmphasis(piece);
  });
  return [...pieces, ...drawn.texts];
}

/** Every stop of every container with an open fact, by both of their IDs. */
function _getOpenCells(input: Input): string[] {
  return input.crates.flatMap(({ id, checkpoints }) => {
    return checkpoints
      .filter(({ state, acknowledged, seal }) => {
        const isReviewed = input.showMonitoring && state !== "logged";
        return isReviewed || !acknowledged || seal !== "intact";
      })
      .map(({ stopId }) => {
        return `${id} ${stopId}`;
      });
  });
}

/** Outlines are there for all open facts while they last, and never else. */
function _assertOpenFactsAreOutlined({
  frame,
  drawn,
  input,
  name,
}: Readonly<Scene>): void {
  const isDue = frame >= OUTLINED.from && frame <= OUTLINED.to;
  const outlined = drawn.ink.filter(isEmphasis).map(({ data }) => {
    return `${data["data-container"]} ${data["data-stop"]}`;
  });
  assert.deepEqual(
    [...new Set(outlined)].sort(),
    isDue ? _getOpenCells(input).sort() : [],
    `${name}: other outlines than open facts`,
  );
}

/**
 * Outlines stand around all open facts while they last. They touch neither
 * those facts nor anything else.
 */
export function assertOutlinesStandFree(scene: Readonly<Scene>): void {
  _assertOpenFactsAreOutlined(scene);
  const { drawn, name } = scene;
  const neighbors = _getOutlineNeighbors(drawn);
  drawn.ink.filter(isEmphasis).forEach((outline) => {
    const crateId = outline.data["data-container"];
    const band = getBand({ drawn, crateId });
    assert.ok(isInside(outline, band), `${name}: leaves row ${crateId}`);
    neighbors.forEach((piece) => {
      const gap = getDistance(outline, piece);
      if (!(gap >= LINE_CLEARANCE)) {
        const what = "label" in piece ? piece.label : JSON.stringify(piece);
        assert.fail(
          `${name}: ${gap} from the outline of ${crateId} to ${what}`,
        );
      }
    });
  });
}

/** Everything above, for one drawn frame. */
export function assertPaintStandsFree(scene: Readonly<Scene>): void {
  assertFactsKeepTheirRow(scene);
  assertHeadingsStandOverStops(scene);
  assertWordsStandFree(scene);
  assertRowsHoldTheirParts(scene);
  assertOutlinesStandFree(scene);
}
