/** A key of a shortcut: `mod` is Command on a Mac and Control elsewhere. */
type ShortcutKey = "mod" | "shift" | "alt" | (string & {});

const MAC_KEYS: Record<string, string> = { mod: "⌘", shift: "⇧", alt: "⌥" };
const OTHER_KEYS: Record<string, string> = {
  mod: "Ctrl",
  shift: "Shift",
  alt: "Alt",
};

/** A shortcut as this computer's own menus write it, such as `⇧⌘Z`. */
export function formatShortcut(keys: readonly ShortcutKey[]): string {
  const isMac = /mac|iphone|ipad/i.test(navigator.userAgent);
  const names = isMac ? MAC_KEYS : OTHER_KEYS;
  return keys
    .map((key) => {
      return names[key] ?? key;
    })
    .join(isMac ? "" : "+");
}
