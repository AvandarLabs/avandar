import { prop } from "@avandar/utils";
import {
  FIT_TEXT_SIZES,
  type FitTextSize,
} from "../../../primitives/FitText/wrapTextToLines";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCargoLayoutFromRoom } from "./getCargoLayoutFromRoom";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { CargoLabelRoom, CargoLabelSize } from "./cargoLabel.types";

type Options = Readonly<{
  size: CargoLabelSize;
  /**
   * Every way to place the labels that belong together, the best one first.
   * The last one is used when none has room for whole words.
   */
  places: ReadonlyArray<readonly CargoLabelRoom[]>;
  /**
   * Whether letters move closer than the theme sets them before a word is
   * broken.
   */
  canTighten?: boolean;
}>;

/** What is left of the theme's letter spacing, from most of it to none. */
const TIGHTER = [0.8, 0.6, 0.4, 0.2, 0];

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

/** The theme's type style, and the same with letters closer and closer. */
function _getRoles({
  role,
  canTighten,
}: Readonly<{
  role: ResolvedTypeStyle;
  canTighten: boolean;
}>): ResolvedTypeStyle[] {
  const { letterSpacing = 0 } = role;
  const shares = canTighten && letterSpacing > 0 ? TIGHTER : [];
  return [
    role,
    ...shares.map((share) => {
      return { ...role, letterSpacing: share * letterSpacing };
    }),
  ];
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
  canTighten = false,
}: Options): WrappedTextSlot[] {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const themeSize = GraphicThemeHooks.useGraphicFontSize(step);
  const item = useTextFitCollector()?.item ?? "stock-graphic";
  const [attempts, ...tighter] = _getRoles({ role: data, canTighten }).map(
    (role) => {
      return _getSizes({ themeSize, usual }).flatMap((fontSize) => {
        return places.map((rooms) => {
          return rooms.map((room) => {
            return { room, fontSize, role, item };
          });
        });
      });
    },
  );
  const roomy = [attempts, ...tighter].flat().find((labels) => {
    return labels.every((label) => {
      return getCargoLayoutFromRoom(label).isRoomy;
    });
  });
  return (roomy ?? attempts[attempts.length - 1])
    .map(getCargoLayoutFromRoom)
    .map(prop("slot"));
}
