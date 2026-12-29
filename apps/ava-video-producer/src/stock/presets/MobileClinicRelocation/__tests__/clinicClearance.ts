import assert from "node:assert/strict";
import { prop } from "@avandar/utils";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import {
  getDistance,
  getUnion,
  isInside,
  isOverlapping,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getInkByData, getWordsBox, type ClinicFrame } from "./clinicStage";
import type { Input } from "../MobileClinicRelocation.schema";

/** One drawn frame, what it was drawn from and how a failure names it. */
export type Scene = {
  drawn: ClinicFrame;
  input: Input;
  name: string;
};

const STAGE: Box = { left: 0, top: 0, right: 960, bottom: 600 };
/** Where the map may put words, left of the roster and under the captions. */
const MAP: Box = { left: 50, top: 80, right: 484, bottom: 352 };
/** The least free space between the words of two rows or two columns. */
const LABEL_CLEARANCE = 4;
/** The least free space between any other two parts of the roster. */
const PART_CLEARANCE = 0.35;
/** The least free space between a site's name and whatever is painted. */
const SITE_CLEARANCE = 4;
/**
 * The most free space between a site's name and its pin. Names that share a
 * line stand as much further from one pin as the other is higher.
 */
const SITE_REACH = { usual: 48, sharedLine: 10 };

type Words = Box & { label: string };

/** Whether ink is a ground that words stand on. */
function _isGround({ data }: Readonly<Ink>): boolean {
  return "data-band" in data;
}

/** Whether a text is the number of a slot, which stands inside its tag. */
function _isTagNumber({ label }: Readonly<{ label: string }>): boolean {
  return /^\d$/.test(label);
}

function _getWords({ texts }: Readonly<ClinicFrame>): Words[] {
  return texts
    .filter(({ label }) => {
      return label.trim() !== "";
    })
    .map((text) => {
      return { ...getLetterBoxFromDrawnText(text), label: text.label };
    });
}

/** No word leaves the picture or meets another word or anything drawn. */
export function assertWordsStandFree({ drawn, name }: Readonly<Scene>): void {
  const words = _getWords(drawn);
  const obstacles = drawn.ink.filter((piece) => {
    return !_isGround(piece);
  });
  words.forEach((text, index) => {
    const where = `${name}: ${text.label}`;
    assert.ok(isInside(text, STAGE), `${where} leaves the picture`);
    words.slice(index + 1).forEach((other) => {
      assert.ok(!isOverlapping(text, other), `${where} on ${other.label}`);
    });
    if (_isTagNumber(text)) {
      return;
    }
    obstacles.forEach((piece) => {
      const found = JSON.stringify(piece);
      assert.ok(!isOverlapping(text, piece), `${where} on ${found}`);
    });
  });
  drawn.ink.forEach((piece) => {
    const found = JSON.stringify(piece);
    assert.ok(isInside(piece, STAGE), `${name}: ${found} leaves the picture`);
  });
}

/** Rows and columns of names keep their distance. */
export function assertNamesStandApart({
  drawn,
  input,
  name,
}: Readonly<Scene>): void {
  const labels = [...input.slots, ...input.people]
    .map(prop("label"))
    .filter((label) => {
      return label.trim() !== "";
    });
  const names = _getWords(drawn).filter(({ label }) => {
    return labels.includes(label);
  });
  assert.equal(names.length, labels.length, `${name}: a name is missing`);
  names.forEach((text, index) => {
    names.slice(index + 1).forEach((other) => {
      const gap = getDistance(text, other);
      const found = `${name}: ${gap} from ${text.label} to ${other.label}`;
      assert.ok(gap >= LABEL_CLEARANCE, found);
    });
  });
}

/** The parts of the roster that must not touch one another. */
function _getRosterParts({
  drawn: { ink },
  input,
}: Readonly<Scene>): Array<{ part: string; box: Box }> {
  const named = [
    ...input.slots.flatMap(({ id }) => {
      return [{ part: `slot ${id}`, name: "data-slot-id", value: id }];
    }),
    ...input.people.map(({ id }) => {
      return { part: `glyph ${id}`, name: "data-person-glyph", value: id };
    }),
    ...input.people.flatMap(({ slotId }) => {
      return slotId === null
        ? []
        : [{ part: `tag ${slotId}`, name: "data-booking", value: slotId }];
    }),
    { part: "header line", name: "data-roster-rule", value: undefined },
    { part: "divider", name: "data-unbooked-rule", value: undefined },
  ];
  return named.flatMap(({ part, name, value }) => {
    const box = getUnion(getInkByData({ ink, name, value }));
    return box ? [{ part, box }] : [];
  });
}

/** Slots, tags, people and lines of the roster keep clear of each other. */
export function assertRosterPartsStandApart(scene: Readonly<Scene>): void {
  const parts = _getRosterParts(scene);
  parts.forEach(({ part, box }, index) => {
    parts.slice(index + 1).forEach((other) => {
      const gap = getDistance(box, other.box);
      const found = `${scene.name}: ${gap} from ${part} to ${other.part}`;
      assert.ok(gap >= PART_CLEARANCE, found);
    });
  });
}

/** The lines around an emphasized pair touch nothing but what they are for. */
export function assertRingsStandFree(scene: Readonly<Scene>): void {
  const { drawn, name } = scene;
  const rings = getInkByData({ ink: drawn.ink, name: "data-ring" });
  const parts = _getRosterParts(scene);
  const words = _getWords(drawn).filter((text) => {
    return !_isTagNumber(text);
  });
  rings.forEach((ring) => {
    const slotId = ring.data["data-highlight"];
    const isOwn = ({ part }: { part: string }): boolean => {
      return part === `slot ${slotId}` || part === `tag ${slotId}`;
    };
    const others = parts.filter((part) => {
      return !isOwn(part);
    });
    others.forEach(({ part, box }) => {
      const gap = getDistance(ring, box);
      const found = `${name}: ${gap} from the ring of ${slotId} to ${part}`;
      assert.ok(gap >= PART_CLEARANCE, found);
    });
    words.forEach((text) => {
      const gap = getDistance(ring, text);
      const found = `${name}: ${gap} from the ring of ${slotId}`;
      assert.ok(gap >= PART_CLEARANCE, `${found} to ${text.label}`);
    });
  });
}

/** The lines from a total to its parts stop short of the parts' marks. */
export function assertLedgerTreesStandFree({
  drawn,
  name,
}: Readonly<Scene>): void {
  const { ink } = drawn;
  const trees = getInkByData({ ink, name: "data-ledger-tree" });
  getInkByData({ ink, name: "data-ledger-mark" }).forEach((mark) => {
    trees.forEach((tree) => {
      const gap = getDistance(tree, mark);
      const found = `${name}: ${gap} to the mark of a part`;
      assert.ok(gap >= PART_CLEARANCE, found);
    });
  });
}

/** The box around the road and everything of the clinic. */
function _getTraffic(ink: readonly Ink[]): Ink[] {
  return ["data-clinic", "data-road"].flatMap((name) => {
    return getInkByData({ ink, name });
  });
}

/**
 * Each site's name stands on the map beside its own pin, clear of both pins,
 * the road, the clinic and the other name.
 */
export function assertSitesAreNamed({
  drawn,
  input,
  name,
}: Readonly<Scene>): void {
  const traffic = _getTraffic(drawn.ink);
  assert.ok(traffic.length > 0, `${name}: no road`);
  const pins = input.sites.map(({ id }) => {
    const pin = getUnion(
      getInkByData({ ink: drawn.ink, name: "data-site-id", value: id }),
    );
    assert.ok(pin, `${name}: no pin for ${id}`);
    return pin;
  });
  const climb = Math.abs(input.sites[0].y - input.sites[1].y) * 200;
  const isLevel = climb <= SITE_REACH.sharedLine;
  const reach = SITE_REACH.usual + (isLevel ? climb : 0);
  input.sites.forEach(({ label }, index) => {
    if (label.trim() === "") {
      return;
    }
    const isSecondOfTwo = index > 0 && input.sites[0].label === label;
    const numBefore = isSecondOfTwo ? 1 : 0;
    const words = getWordsBox({ drawn, label, numBefore });
    const where = `${name}: ${label}`;
    assert.ok(isInside(words, MAP), `${where} ${JSON.stringify(words)}`);
    const [own, other] = [pins[index], pins[1 - index]].map((pin) => {
      return getDistance(words, pin);
    });
    assert.ok(own <= reach, `${where} is ${own} from its pin`);
    assert.ok(own < other, `${where} is nearer to the other pin`);
    [...pins, ...traffic].forEach((piece) => {
      const gap = getDistance(words, piece);
      const found = `${where} ${gap} to ${JSON.stringify(piece)}`;
      assert.ok(gap >= SITE_CLEARANCE, found);
    });
  });
}

/** Everything above, for one drawn frame. */
export function assertPaintStandsFree(scene: Readonly<Scene>): void {
  assertWordsStandFree(scene);
  assertNamesStandApart(scene);
  assertRosterPartsStandApart(scene);
  assertRingsStandFree(scene);
  assertLedgerTreesStandFree(scene);
  assertSitesAreNamed(scene);
}
