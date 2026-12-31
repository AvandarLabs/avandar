/**
 * True once a turn was stopped or overtaken, so its response must not change
 * the app or the chat. Called while a chat response is applied.
 */
export function isTurnResponseAbandoned(
  options: Readonly<{ signal?: AbortSignal; isGenerationStale: () => boolean }>,
): boolean {
  return Boolean(options.signal?.aborted) || options.isGenerationStale();
}
