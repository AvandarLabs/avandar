/**
 * Returns whether an `addDataPageBlock` result should be queued onto the
 * current data page editor. Untargeted blocks must not buffer for the next
 * data page the user opens.
 */
export function shouldQueueDataPageBlock(
  dataPageId: string | undefined,
): boolean {
  return dataPageId !== undefined && dataPageId.length > 0;
}
