/**
 * Whether a reply only announces its SQL, which the chat replaces with a
 * sentence about how the query ended.
 *
 * `applyChatTurnResponse` uses it to replace the text, and
 * `loadLocalizedReply` to ignore the text when it picks the language of that
 * sentence.
 */
export function isSqlAnnouncement(text: string): boolean {
  return /^here is the sql i ran\b/i.test(text);
}
