/**
 * The IDs of one thing that a person wants to save. Every attempt to save it
 * sends the same two IDs, so a repeat after a lost answer stores it once.
 */
export type Intention = {
  /** Names the save, so a repeat is recognized as the same save. */
  operationId: string;
  /** The ID that the new record gets. */
  recordId: string;
};

/**
 * Begins something new to save, with IDs that nothing else has. Keep the
 * result until the save succeeds, for example beside an unsent draft, and use
 * it again for each repeat. Call this again once the person changes what they
 * are saving.
 */
export function beginIntention(): Intention {
  return { operationId: crypto.randomUUID(), recordId: crypto.randomUUID() };
}
