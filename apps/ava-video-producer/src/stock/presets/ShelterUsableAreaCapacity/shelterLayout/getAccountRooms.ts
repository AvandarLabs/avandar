import { TABLE } from "../shelterPlaces.constants";
import { ACCOUNTS } from "./accounts.constants";
import { getRowHeights } from "./getRowHeights/getRowHeights";
import type { StackRoom } from "../WordStack/wordStackHelpers";
import type { Account, AccountRooms } from "./shelterLayout.types";

type RowOptions = {
  account: Account;
  /** The line around the boxes. */
  line: number;
};

/** From the edge of a row to the middle of the line of its box, if any. */
function _getBoxInset({ account, line }: Readonly<RowOptions>): number {
  const isBoxed = account === "shortfall" || account === "spare";
  return isBoxed ? (TABLE.box.gap + line) / 2 : 0;
}

/** What a row's words leave free of it, over them and under them alike. */
function _getInset(options: Readonly<RowOptions>): number {
  const boxInset = _getBoxInset(options);
  return TABLE.margin + boxInset + (boxInset > 0 ? options.line / 2 : 0);
}

/** The rows of the accounts, and what is left of each for its words. */
export function getAccountRooms({
  wordHeights,
  line,
}: Readonly<{
  /** How high the words of each account are, in the order of the rows. */
  wordHeights: readonly number[];
  /** The line around the boxes. */
  line: number;
}>): AccountRooms & {
  /** Whether the table is high enough for all of them. */
  isFitting: boolean;
} {
  const { top, bottom } = TABLE.accounts;
  const needs = ACCOUNTS.map((account, index) => {
    return wordHeights[index] + 2 * _getInset({ account, line });
  });
  const heights = getRowHeights({ needs, height: bottom - top });
  const getRooms = (
    getMargin: (account: Account) => number,
  ): Record<Account, StackRoom> => {
    return Object.fromEntries(
      ACCOUNTS.map((account, index) => {
        const rowTop = heights.slice(0, index).reduce((sum, height) => {
          return sum + height;
        }, top);
        const margin = getMargin(account);
        const room: StackRoom = {
          top: rowTop + margin,
          bottom: rowTop + heights[index] - margin,
          align: "middle",
        };
        return [account, room];
      }),
    ) as Record<Account, StackRoom>;
  };
  const height = needs.reduce((sum, need) => {
    return sum + need;
  }, 0);
  return {
    isFitting: height <= bottom - top,
    accounts: getRooms((account) => {
      return _getBoxInset({ account, line });
    }),
    accountWords: getRooms((account) => {
      return _getInset({ account, line });
    }),
  };
}
