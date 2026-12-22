/** Where an assistant message keeps the text a hosted model may read. */
const MODEL_TEXT_KEY = "hostedText";

/** A message's metadata, as the stored chat thread keeps it. */
type AnswerMetadata = Readonly<{ custom?: Record<string, unknown> }>;

/**
 * Keeps, beside a hosted agent reply the user reads with real values, the
 * model-safe text with its placeholders (`<value 1>`). The chat shows
 * the real text. Anything that sends the thread back to a hosted model, such
 * as the recap of a conversation the agent has not seen or the request for
 * a chat title, reads this safe text instead, so a held value never
 * leaves the device even after a reload has lost the vault that knew it.
 * The text lives in the message's `metadata.custom`, which the stored thread
 * keeps.
 */
export const HostedAnswerText = {
  /**
   * The message metadata that keeps `hostedText`. Use it when display text
   * differs or a local confirmation provides a separate model-safe sentence.
   */
  toMetadata: (hostedText: string): { custom: { hostedText: string } } => {
    return { custom: { [MODEL_TEXT_KEY]: hostedText } };
  },

  /**
   * The text a hosted model may read for an assistant reply: the stored
   * model-safe sentence when one was kept, else the text shown.
   */
  getModelText: (
    options: Readonly<{ text: string; metadata: AnswerMetadata | undefined }>,
  ): string => {
    const kept = options.metadata?.custom?.[MODEL_TEXT_KEY];
    return typeof kept === "string" ? kept : options.text;
  },
};
