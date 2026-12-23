/**
 * Where the tools, the folio and the work stand, in canvas units. Tool A
 * ends at 294 and Tool B starts at 486, so the open folio waits between
 * them. Tool B holds the folio and the unloaded work side by side.
 */
export const TRANSFER_LAYOUT = {
  /** One row per artifact, shared by originals, copies and cover entries. */
  row: { top: 210, pitch: 86 },
  /** Size of an original and of its copy. */
  card: { width: 240, height: 80 },
  /** Left edge of the originals in Tool A. */
  originalX: 50,
  /** The folio, open between the tools and then carried into Tool B. */
  folio: {
    width: 180,
    top: 198,
    /** Left edge while it is packed, between the tools. */
    openX: 300,
    /** Left edge once it is carried into Tool B. */
    carrierX: 492,
    /** From the folio's left edge to its load and its cover entries. */
    padding: 12,
    /** How far the handle rises over the folio. */
    handleHeight: 14,
  },
  /** Left edge of the unloaded copies in Tool B. */
  stackX: 684,
  /** Height of both tabletops, with the left and right end of each. */
  bench: { y: 556, source: [36, 294], destination: [486, 936] },
} as const;
