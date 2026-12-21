import { isPlainObject, isString, traverse } from "@avandar/utils";

/** Outcome of scanning a full Puck document for a card-scoped Map block ID. */
export type MapCardDocumentScan = "already_saved" | "collision" | "absent";

function _isPuckBlockWithId(
  options: Readonly<{ node: unknown; blockId: string }>,
): boolean {
  const { node, blockId } = options;
  if (!isPlainObject(node) || !isString(node["type"])) {
    return false;
  }
  const props: unknown = node["props"];
  return isPlainObject(props) && props["id"] === blockId;
}

/**
 * Recursively scans a Puck document (top-level `content`, nested slots,
 * sections, Cards, and legacy `zones`) for any block carrying `blockId`.
 * Returns `"already_saved"` only when every matching block is a `Map` block
 * pointing at `mapId`, `"collision"` if any block with `blockId` differs, or
 * `"absent"` when no block uses `blockId`.
 */
export function inspectDocumentForMapCard(
  options: Readonly<{
    document: unknown;
    blockId: string;
    mapId: string;
  }>,
): MapCardDocumentScan {
  if (!isPlainObject(options.document)) {
    return "absent";
  }
  let matched = false;
  let collided = false;
  traverse(options.document, (node) => {
    if (
      collided ||
      !_isPuckBlockWithId({ node, blockId: options.blockId })
    ) {
      return;
    }
    const block = node as { type: string; props: Record<string, unknown> };
    matched = true;
    if (block.type !== "Map" || block.props["mapId"] !== options.mapId) {
      collided = true;
    }
  });
  if (collided) {
    return "collision";
  }
  return matched ? "already_saved" : "absent";
}

/**
 * True when any block at any depth in a Puck document (top-level `content`,
 * nested slots/Cards/sections, or `zones`) already carries `blockId`.
 */
export function hasBlockIdInDocument(
  options: Readonly<{ document: unknown; blockId: string | undefined }>,
): boolean {
  if (!options.blockId || !isPlainObject(options.document)) {
    return false;
  }
  let found = false;
  traverse(options.document, (node) => {
    if (!found && _isPuckBlockWithId({ node, blockId: options.blockId! })) {
      found = true;
    }
  });
  return found;
}
