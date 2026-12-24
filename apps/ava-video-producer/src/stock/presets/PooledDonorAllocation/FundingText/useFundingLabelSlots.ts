import { prop } from "@avandar/utils";
import {
  FIT_TEXT_SIZES,
  type FitTextSize,
} from "../../../primitives/FitText/wrapTextToLines";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getFundingLayoutFromRoom } from "./getFundingLayoutFromRoom";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FundingLabelRoom, FundingLabelSize } from "./fundingLabel.types";

/** What the letters of some labels are set in. */
export type FundingLabelType = {
  fontSize: number;
  /** The space between two letters, by type size. */
  letterSpacing: number;
};

type Options = Readonly<{
  size: FundingLabelSize;
  /** The labels that belong together, or how their rooms follow the type. */
  rooms:
    | readonly FundingLabelRoom[]
    | ((type: FundingLabelType) => readonly FundingLabelRoom[]);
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
function _getRoles(role: Readonly<ResolvedTypeStyle>): ResolvedTypeStyle[] {
  const { letterSpacing = 0 } = role;
  const shares = letterSpacing > 0 ? TIGHTER : [];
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
 * smallest one that words are fitted at. Letters move closer than the theme
 * sets them before a word is broken.
 */
export function useFundingLabelSlots({
  size: { step, usual },
  rooms,
}: Options): WrappedTextSlot[] {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const themeSize = GraphicThemeHooks.useGraphicFontSize(step);
  const item = useTextFitCollector()?.item ?? "stock-graphic";
  const [attempts, ...tighter] = _getRoles(data).map((role) => {
    const { letterSpacing = 0 } = role;
    return _getSizes({ themeSize, usual }).map((fontSize) => {
      const own =
        typeof rooms === "function"
          ? rooms({ fontSize, letterSpacing })
          : rooms;
      return own.map((room) => {
        return { room, fontSize, role, item };
      });
    });
  });
  const roomy = [attempts, ...tighter].flat().find((labels) => {
    return labels.every((label) => {
      return getFundingLayoutFromRoom(label).isRoomy;
    });
  });
  return (roomy ?? attempts[attempts.length - 1])
    .map(getFundingLayoutFromRoom)
    .map(prop("slot"));
}
