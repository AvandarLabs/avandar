import { propEq } from "@avandar/utils";
import {
  getPaintedInkFromMarkup,
  isInside,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { drillStage, getCards } from "./drillStage";
import { getTextsFromMarkup } from "./getTextsFromMarkup";
import type { Input } from "../NestedDrilldownWindow.schema";

/** No line is wider or strays further than this, by hand or not. */
const WIDEST_LINE = 14;
const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };

/**
 * Every card that shares paint with another card, an edge, or a word that is
 * neither its name nor its value.
 */
export function listCardClashes(
  shot: Readonly<{ frame: number; input: Input; themeName?: string }>,
): string[] {
  const markup = drillStage.draw(shot);
  const { records } = shot.input;
  const cards = [...getCards(markup)];
  const texts = getTextsFromMarkup(markup);
  const edges = getPaintedInkFromMarkup(markup).filter(
    ({ data, left, top, right, bottom }) => {
      const isLine = right - left <= WIDEST_LINE || bottom - top <= WIDEST_LINE;
      return isLine && data["data-record-id"] === undefined;
    },
  );
  return cards.flatMap(([id, card], index) => {
    const own = records.find(propEq("id", id))!;
    const isClash = (box: Readonly<Box>): boolean => {
      return isOverlapping(card, box);
    };
    return [
      ...cards
        .slice(index + 1)
        .filter(([, other]) => {
          return isClash(other);
        })
        .map(([other]) => {
          return `${id} on ${other}`;
        }),
      ...texts
        .filter((text) => {
          const isOwn =
            text.label === own.label || text.data["data-record-card"] === id;
          return !isOwn && isClash(text);
        })
        .map(({ label }) => {
          return `${id} on "${label}"`;
        }),
      ...edges.filter(isClash).map(({ data }) => {
        return `${id} on an edge of ${JSON.stringify(data)}`;
      }),
      ...(isInside(card, STAGE) ? [] : [`${id} off the stage`]),
    ];
  });
}
