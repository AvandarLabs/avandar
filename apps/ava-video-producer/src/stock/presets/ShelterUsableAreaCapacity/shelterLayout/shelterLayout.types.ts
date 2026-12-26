import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../ShelterUsableAreaCapacity.schema";
import type { StackRoom } from "../WordStack/getWordStack";
import type { ACCOUNTS } from "./accounts.constants";

/** One step from the usable area to the places. */
export type Account = (typeof ACCOUNTS)[number];

/** What a layout depends on. */
export type LayoutOptions = Readonly<{
  input: Input;
  /** The theme's type style. */
  role: ResolvedTypeStyle;
  /** The theme's sizes, before anything has to fit. */
  themeSizes: { words: number; figure: number; area: number };
  /** The line around the boxes and the pieces of the ruler. */
  line: number;
}>;

/** The sizes of all figures, and the column that the largest ones leave. */
export type FigureSizes = {
  /** One size for all figures of the accounts. */
  figure: FitTextSize;
  /** The size of the areas of the roles. */
  area: FitTextSize;
  /** The size of the numbers on the tiles. */
  number: FitTextSize;
  /** The size of the number of places on the ruler. */
  used: FitTextSize;
  /** The words over the plan and over the ruler. */
  planWords: { x: number; width: number };
};

/** The rows of the accounts. */
export type AccountRooms = {
  /** The row of each account, or the box in it. */
  accounts: Record<Account, StackRoom>;
  /** What the row leaves for its words. */
  accountWords: Record<Account, StackRoom>;
};

/** The column of the words of the rest. */
export type RestColumn = { x: number; width: number; anchor: "start" | "end" };

/** Sizes and places that all words and figures of an input have room for. */
export type ShelterLayout = FigureSizes &
  AccountRooms & {
    /** The size of the line over everything. */
    context: FitTextSize;
    /** One size for all words under it. */
    words: FitTextSize;
    gross: { room: StackRoom; hasUnit: boolean };
    usable: StackRoom;
    rulerTop: number;
    /** The words of the rest: under it, or up to the edge of the column. */
    rest: RestColumn & { room: StackRoom };
  };
