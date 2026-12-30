import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { getPaintedInkFromMarkup } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { TRAY } from "../capacityPlaceHelpers";

type Tab = {
  id: string;
  x: number;
  y: number;
  isDashed: boolean;
};

function _getNumber({
  markup,
  name,
}: Readonly<{ markup: string; name: string }>): number {
  return Number(markup.match(new RegExp(` ${name}="([^"]*)"`))![1]);
}

/** The tabs of a frame, those already in the workspace first. */
export function getTabsFromMarkup(markup: string): Tab[] {
  return [...markup.matchAll(/<rect data-resource-tab="([^"]*)"[^>]*>/g)].map(
    ([rect, id]) => {
      return {
        id,
        x: _getNumber({ markup: rect, name: "x" }),
        y: _getNumber({ markup: rect, name: "y" }),
        isDashed: rect.includes("stroke-dasharray"),
      };
    },
  );
}

/**
 * What runs into the words of a frame. A waiting tab moves up over the base
 * of the tray, and what its opaque card covers cannot strike its words.
 */
export function listCapacityClashes(markup: string): string[] {
  const cards = getPaintedInkFromMarkup(markup).filter((ink) => {
    const isCard = ink.data["data-resource-tab"] !== undefined;
    return isCard && ink.bottom > TRAY.bottom && ink.top < TRAY.bottom;
  });
  return listWordClashes({ markup }).filter((clash) => {
    const [left, top] = clash
      .match(/" ([\d.]+) ([\d.]+)/)!
      .slice(1)
      .map(Number);
    const isCovered = cards.some((card) => {
      return (
        left >= card.left &&
        left < card.right &&
        top >= card.top &&
        top < card.bottom
      );
    });
    return !(isCovered && clash.includes("runs into a line"));
  });
}

/** Where the right edge of the tray is. */
export function getEdgeFromMarkup(markup: string): number {
  return Number(
    markup.match(/d="M80 220 H([^ ]*)[^>]*data-capacity-tray=""/)![1],
  );
}

/** How many places are drawn, and how many of them were added. */
export function getPlacesFromMarkup(markup: string): {
  current: number;
  extra: number;
} {
  return {
    current: [...markup.matchAll(/data-current-slot=/g)].length,
    extra: [...markup.matchAll(/data-extra-slot=/g)].length,
  };
}
