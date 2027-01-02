import { match, P } from "ts-pattern";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import { EmptySpots } from "$/models/DataPage/reader/EmptySpots/EmptySpots.ts";

type Block = DataPageDocument.Block;

/** What was found in one or more lists of blocks. */
type Findings = { hasContent: boolean; hasLeftOut: boolean };

/** Whether a block only makes room, so nothing would be missed without it. */
function _isSpacing(inputBlock: Readonly<Block>): boolean {
  return match(inputBlock)
    .with({ type: "divider" }, () => {
      return true;
    })
    .with({ type: P.union("paragraph", "heading") }, (block) => {
      return EmptySpots.isBlankLine(block.content);
    })
    .with({ type: "quote" }, (block) => {
      return EmptySpots.isBlankLine(block.content) && !block.cite?.trim();
    })
    .with({ type: "list" }, (block) => {
      return EmptySpots.isBlankList(block.list);
    })
    .with(
      {
        type: P.union(
          "image",
          "gadget",
          "code",
          "row",
          "canvas",
          "container",
          "unknown",
        ),
      },
      () => {
        return false;
      },
    )
    .exhaustive();
}

/**
 * The blocks under a heading, up to the next nonblank heading of the same or
 * higher level.
 */
function _getBlocksUnderHeading(
  options: Readonly<{
    blocks: readonly Block[];
    index: number;
  }>,
): readonly Block[] {
  const { blocks, index } = options;
  const heading = blocks[index];
  const following = blocks.slice(index + 1);
  if (heading?.type !== "heading") {
    return following;
  }
  const end = following.findIndex((block) => {
    // An authored heading divides the sections even if its own section goes.
    return (
      block.type === "heading" &&
      block.level <= heading.level &&
      !_isSpacing(block)
    );
  });
  return end === -1 ? following : following.slice(0, end);
}

function _createListFindings({
  leftOut,
  listsWithOmittedEntries,
  insides,
}: Readonly<{
  leftOut: ReadonlySet<Block>;
  listsWithOmittedEntries: ReadonlySet<Block>;
  insides: ReadonlyMap<Block, Findings>;
}>): (blocks: readonly Block[]) => Findings {
  const isContent = (block: Block): boolean => {
    const hasOwnTitle = block.type === "container" && Boolean(block.title);
    const inside = insides.get(block);
    return (
      !leftOut.has(block) &&
      !_isSpacing(block) &&
      (inside === undefined || inside.hasContent || hasOwnTitle)
    );
  };
  return (blocks: readonly Block[]): Findings => {
    return {
      hasContent: blocks.some(isContent),
      hasLeftOut: blocks.some((block) => {
        return leftOut.has(block) || listsWithOmittedEntries.has(block);
      }),
    };
  };
}

function _isPointless(findings: Findings | undefined): boolean {
  return findings !== undefined && findings.hasLeftOut && !findings.hasContent;
}

function _markPointlessHeadings({
  blocks,
  leftOut,
  getFindings,
}: Readonly<{
  blocks: readonly Block[];
  leftOut: Set<Block>;
  getFindings: ReturnType<typeof _createListFindings>;
}>): void {
  // The last heading first, so a heading whose only subheading goes, goes
  // too.
  [...blocks].reverse().forEach((block, reverseIndex) => {
    const index = blocks.length - 1 - reverseIndex;
    if (
      block.type === "heading" &&
      !_isSpacing(block) &&
      _isPointless(getFindings(_getBlocksUnderHeading({ blocks, index })))
    ) {
      leftOut.add(block);
    }
  });
}

/**
 * Finds the page blocks to omit when preparing a document for readers.
 * This includes empty spots and blocks this version cannot read.
 *
 * - A heading goes when something under it was left out and nothing to read
 *   remains there. A heading that never had anything under it stays, because
 *   its author put it there on its own.
 * - A column, canvas item or box goes in the same case, with its blank lines.
 *   One that only ever held blank lines stays: someone made that room.
 */
export function getLeftOutBlocks(
  document: Readonly<DataPageDocument.T>,
): ReadonlySet<Block> {
  const leftOut = new Set<Block>();
  const listsWithOmittedEntries = new Set<Block>();
  const insides = new Map<Block, Findings>();

  const getFindings = _createListFindings({
    leftOut,
    listsWithOmittedEntries,
    insides,
  });
  // Inner lists come first, so what a block holds is settled before the block.
  DataPageDocument.getBlockLists(document).forEach(({ parent, blocks }) => {
    blocks.forEach((block) => {
      const omission = EmptySpots.getBlockOmission(block);
      if (
        block.type === "unknown" ||
        omission === "emptySpot" ||
        _isPointless(insides.get(block))
      ) {
        leftOut.add(block);
      } else if (omission === "listEntries") {
        listsWithOmittedEntries.add(block);
      }
    });

    _markPointlessHeadings({ blocks, leftOut, getFindings });

    if (parent === undefined) {
      return;
    }
    const findings = getFindings(blocks);
    if (_isPointless(findings)) {
      blocks.forEach((block) => {
        leftOut.add(block);
      });
    }
    const before = insides.get(parent);
    insides.set(parent, {
      hasContent: findings.hasContent || before?.hasContent === true,
      hasLeftOut: findings.hasLeftOut || before?.hasLeftOut === true,
    });
  });
  return leftOut;
}
