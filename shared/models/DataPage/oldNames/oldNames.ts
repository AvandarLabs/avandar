/**
 * Data pages used to be called dashboards. These are the old names that the
 * app still reads from a browser or cleans up in storage. New code never needs
 * them.
 */

/**
 * The storage folder published pages were in. Its files are copies that
 * nobody can open. Remove this once `ava data-pages copy-files --clean-up` has
 * run in production.
 */
export const OLD_SNAPSHOT_FOLDER = "dashboards";

/** Start of the localStorage key of a chat session's page cards. */
export const OLD_PAGE_CARDS_KEY = "ava.chat.dashboardCards";

/**
 * What the browser stored under the old names, and what it is now. A quote
 * that a person typed is stored with a backslash before it, so the patterns
 * with quotes never match typed text. The mention pattern has no quotes: a
 * whole mention token with an id that a person typed or pasted is also read
 * under today's name.
 */
const RENAMED_TEXTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/"gadgetType":"dashboard(_tile)?"/g, '"gadgetType":"data_page$1"'],
  [/@\{dashboard(_tile)?:(?=[0-9a-fA-F-]{36}[/}])/g, "@{data_page$1:"],
  [/"name":"agent-dashboard-block"/g, '"name":"agent-data-page-block"'],
  [/"dashboard(Id|Name)":/g, '"dataPage$1":'],
];

/**
 * Turns the text of a localStorage record into one with today's names, so the
 * code that parses it knows one name only. The record itself stays as it is
 * until something writes it again.
 */
export function translateStoredNames(text: string): string {
  return RENAMED_TEXTS.reduce((translated, [oldText, newText]) => {
    return translated.replace(oldText, newText);
  }, text);
}
