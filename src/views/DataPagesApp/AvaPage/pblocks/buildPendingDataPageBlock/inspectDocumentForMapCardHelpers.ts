import { isPlainObject, isString, traverse } from "@avandar/utils";

/**
 * Outcome of scanning a Puck document for a card-scoped Map block id.
 * Use it when deciding whether a Map card retry is already saved or collides
 * with another block id.
 */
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
 * Returns whether a card-scoped Map block id is already saved, collides with
 * another block, or is absent. Use it when confirming a Map card retry, for
 * example before inserting the same block id again.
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
    if (collided || !_isPuckBlockWithId({ node, blockId: options.blockId })) {
      return;
    }
    const block = node as { type: string; props: Record<string, unknown> };
    matched = true;
    if (block.type !== "Map" || block.props["mapId"] !== options.mapId) {
      collided = true;
    }
  });
  return collided ? "collision" : matched ? "already_saved" : "absent";
}

/**
 * Returns true when any block in a Puck document already carries `blockId`.
 * Use it when an editor merge must avoid inserting a duplicate block id.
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
