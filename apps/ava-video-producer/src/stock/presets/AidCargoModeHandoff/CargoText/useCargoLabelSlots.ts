import { prop } from "@avandar/utils";
import {
  FIT_TEXT_SIZES,
  type FitTextSize,
} from "../../../primitives/FitText/wrapTextToLines";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCargoLayoutFromRoom } from "./getCargoLayoutFromRoom";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { CargoLabelRoom, CargoLabelSize } from "./cargoLabel.types";

type Options = Readonly<{
  size: CargoLabelSize;
  /**
   * Every way to place the labels that belong together, the best one first.
   * The last one is used when none has room for whole words.
   */
  places: ReadonlyArray<readonly CargoLabelRoom[]>;
}>;

/** From the theme's size down to the usual one, or only a smaller one. */
function _getSizes({
  themeSize,
  usual,
}: Readonly<{ themeSize: number; usual: FitTextSize }>): FitTextSize[] {
  const allowed = [...FIT_TEXT_SIZES].reverse().filter((fontSize) => {
    return fontSize <= themeSize;
  });
  const grown = allowed.filter((fontSize) => {
    return fontSize >= usual;
  });
  return grown.length > 0 ? grown : [allowed[0] ?? FIT_TEXT_SIZES[0]];
}

/**
 * What to measure and paint for some labels that belong together, all at one
 * type size: the theme's size for them, as far as every one of them has the
 * room to stay whole. A theme's smaller size is always followed, down to the
 * smallest one that words are fitted at.
 */
export function useCargoLabelSlots({
  size: { step, usual },
  places,
}: Options): WrappedTextSlot[] {
  const { data: role } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const themeSize = GraphicThemeHooks.useGraphicFontSize(step);
  const item = useTextFitCollector()?.item ?? "stock-graphic";
  const attempts = _getSizes({ themeSize, usual }).flatMap((fontSize) => {
    return places.map((rooms) => {
      return rooms.map((room) => {
        return { room, fontSize, role, item };
      });
    });
  });
  const roomy = attempts.find((labels) => {
    return labels.every((label) => {
      return getCargoLayoutFromRoom(label).isRoomy;
    });
  });
  return (roomy ?? attempts[attempts.length - 1])
    .map(getCargoLayoutFromRoom)
    .map(prop("slot"));
}
