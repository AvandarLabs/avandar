import assert from "node:assert/strict";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getDistance,
  getPaintedInkFromMarkup,
  getUnion,
  isInside,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { draftStage, getTimedItems } from "./draftStage";
import type { Input } from "../UtteranceToModelDraft.schema";

/** How far a phrase stays from words, in units of the stage. */
const LEAST_DISTANCE = 2;
const STAGE: Box = { left: 0, top: 0, right: 960, bottom: 600 };
/** What leaves a part of a drawing out. */
const CUTS = / (?:clip-path|mask)="[^"]*"/gu;

/** The markup of the group a phrase travels in, with all that is in it. */
export function getCopyGroup({
  markup,
  id,
}: Readonly<{ markup: string; id: string }>): { start: number; end: number } {
  const start = markup.lastIndexOf("<g", markup.indexOf(`phrase-copy="${id}"`));
  assert.ok(start >= 0, `no phrase ${id}`);
  const tags = [...markup.slice(start).matchAll(/<(\/?)g\b[^>]*?(\/?)>/gu)];
  let depth = 0;
  const last = tags.find(([, closing, selfClosing]) => {
    depth += closing ? -1 : selfClosing ? 0 : 1;
    return depth === 0;
  })!;
  return { start, end: start + last.index + last[0].length };
}

/** The groups that are open at a place of the markup, from the outside in. */
function _getOpenTags({
  markup,
  end,
}: Readonly<{ markup: string; end: number }>): string[] {
  return [
    ...markup.slice(0, end).matchAll(/<(\/?)[\w:]+[^>]*?(\/?)>/gu),
  ].reduce<string[]>((open, [tag, closing, selfClosing]) => {
    if (closing) {
      return open.slice(0, -1);
    }
    return selfClosing ? open : [...open, tag];
  }, []);
}

/** What some markup paints at full size, inside the groups around it. */
function _getUncutInk({
  around,
  markup,
}: Readonly<{ around: readonly string[]; markup: string }>): Box[] {
  return getPaintedInkFromMarkup(
    [...around, markup].join("").replace(CUTS, ""),
  );
}

function _describe({ left, top, right, bottom }: Readonly<Box>): string {
  return [left, top, right, bottom].map(Math.round).join(" ");
}

/**
 * Everything that keeps a phrase from being seen whole on one frame: the edge
 * of the stage, a clip or a mask on it, anything that is painted later and over
 * it, and words that it runs into, whether they are over it or under it.
 */
export function listHindrances({
  markup,
  id,
}: Readonly<{ markup: string; id: string }>): string[] {
  const { start, end } = getCopyGroup({ markup, id });
  const group = markup.slice(start, end);
  const around = _getOpenTags({ markup, end: start });
  const cuts = [...around, group].flatMap((part) => {
    return part.match(CUTS) ?? [];
  });
  const slip = getUnion(_getUncutInk({ around, markup: group }));
  const words = getWordsFromMarkup(markup.replace(CUTS, ""));
  if (!slip) {
    return ["nothing is painted"];
  }
  const own = words.filter((word) => {
    return isInside(word, slip);
  });
  const later = { around, markup: markup.slice(end) };
  const covers = _getUncutInk(later).filter((ink) => {
    return getDistance(ink, slip) === 0;
  });
  const struck = words.filter((word) => {
    return !own.includes(word) && getDistance(word, slip) < LEAST_DISTANCE;
  });
  return [
    ...cuts.map((cut) => {
      return `cut by${cut}`;
    }),
    ...(isInside(slip, STAGE) ? [] : [`${_describe(slip)} leaves the stage`]),
    ...(own.length === 1 ? [] : [`${own.length} texts on the slip`]),
    ...covers.map((ink) => {
      return `${_describe(slip)} is covered by ${_describe(ink)}`;
    }),
    ...struck.map((word) => {
      return `${_describe(slip)} runs into "${word.label}" ${_describe(word)}`;
    }),
  ];
}

/** Every hindrance on every quarter frame that any phrase travels on. */
export function listTravelHindrances({
  input,
  themeName,
}: Readonly<{ input: Input; themeName: string }>): string[] {
  return getTimedItems(input).flatMap(({ id, cue, land }) => {
    return getQuarterFrames({ from: cue, to: land - 0.25 }).flatMap((frame) => {
      const markup = draftStage.drawShot({ frame, input, themeName });
      return listHindrances({ markup, id }).map((hindrance) => {
        return `${id} f${frame}: ${hindrance}`;
      });
    });
  });
}
