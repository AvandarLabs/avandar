/** Removes SQL fences before the chat displays or classifies reply text. */
export function stripSqlFences(text: string): string {
  return text.replace(/```(?:sql)?[\s\S]*?```/gi, "").trim();
}
