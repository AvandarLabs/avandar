import {
  ATTACHED_CLEARED_BLOCK,
  ATTACHED_UNCHANGED_BLOCK,
  PAGE_UNCHANGED_BLOCK,
} from "$/agent/pageContext/buildAgentTurnText.ts";

/**
 * What the blocks that start an agent turn say about data pages, for a
 * reader that cannot see the structured page and gadgets behind them, such
 * as the offline agent, which receives the turn as text.
 */
export type TurnDataPageContext = {
  /**
   * The page last sent in full is a data page. A turn whose page block says
   * "unchanged" keeps the answer the turn before it gave.
   */
  isPageDataPage: boolean;
  /**
   * The tray's last full block holds a data page or a chart from one. A
   * turn whose attached block says "unchanged" keeps the answer the turn
   * before it gave.
   */
  isAttachedDataPage: boolean;
  /**
   * This turn alone has a data page card line or an `@` mention of a
   * data page or a chart from one.
   */
  hasDataPageInTurn: boolean;
};

/**
 * The page block's lines that name a data page: the page line of a
 * data page (the data page list page reads `Dashboard list`), and the
 * line with the open data page's name. Names are written as quoted JSON
 * strings, so a name can never start a line of its own.
 */
const DATA_PAGE_PAGE_LINE = /^(?:Page: Dashboard$|Dashboard: )/m;

/** An attached block's numbered line for a data page or one of its charts. */
const ATTACHED_DATA_PAGE_LINE = /^\d+\. (?:Dashboard|Chart) /m;

/** A mentioned block's line for a data page or one of its charts. */
const MENTIONED_DATA_PAGE_LINE = /^@"(?:[^"\\]|\\.)*": (?:Dashboard|Chart) /m;

function _readBlock({
  blocks,
  tag,
}: {
  blocks: string;
  tag: string;
}): string | undefined {
  return new RegExp(`<${tag}>[\\s\\S]*?</${tag}>`).exec(blocks)?.[0];
}

/**
 * The page flag for a turn: false without a page block, carried over from
 * `previous` when the block says "unchanged", else read from the block.
 */
function _readPageFlag({
  blocks,
  previous,
}: {
  blocks: string;
  previous: boolean;
}): boolean {
  const page = _readBlock({ blocks, tag: "current_page" });
  if (page === undefined) {
    return false;
  }
  return page === PAGE_UNCHANGED_BLOCK
    ? previous
    : DATA_PAGE_PAGE_LINE.test(page);
}

/**
 * The tray flag for a turn: false without an attached block or once it is
 * cleared, carried over from `previous` when it says "unchanged", else read
 * from the block.
 */
function _readAttachedFlag({
  blocks,
  previous,
}: {
  blocks: string;
  previous: boolean;
}): boolean {
  const attached = _readBlock({ blocks, tag: "attached" });
  if (attached === undefined || attached === ATTACHED_CLEARED_BLOCK) {
    return false;
  }
  return attached === ATTACHED_UNCHANGED_BLOCK
    ? previous
    : ATTACHED_DATA_PAGE_LINE.test(attached);
}

/**
 * Reads whether a turn's leading blocks (as `splitAgentTurnText` returns
 * them) involve a data page: the page is one, a data page or chart is
 * attached or mentioned, or a data page card line is there. `previous` is
 * the page and tray flags the turn before returned, so a block that says
 * "unchanged" keeps its earlier answer.
 *
 * Use it to decide whether a turn can be about a data page, for example to
 * offer a data page tool only then.
 */
export function getDataPageContextFromTurnBlocks(
  blocks: string,
  previous: Pick<
    TurnDataPageContext,
    "isPageDataPage" | "isAttachedDataPage"
  >,
): TurnDataPageContext {
  const mentioned = _readBlock({ blocks, tag: "mentioned" }) ?? "";
  return {
    isPageDataPage: _readPageFlag({
      blocks,
      previous: previous.isPageDataPage,
    }),
    isAttachedDataPage: _readAttachedFlag({
      blocks,
      previous: previous.isAttachedDataPage,
    }),
    hasDataPageInTurn:
      blocks.includes("<dashboard_card>") ||
      MENTIONED_DATA_PAGE_LINE.test(mentioned),
  };
}
