/**
 * Tests resolved interface paint, such as connector or completion colors,
 * for nonzero alpha. Theme colors are validated hex. Content literals
 * are opaque.
 */
export function hasVisibleInterfaceColor(color: string): boolean {
  return !/^#[0-9a-f]{6}00$/i.test(color);
}
