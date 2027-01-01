/**
 * Tells whether two values are the same once they are stored on this device.
 * A record that was read back is a new object without its undefined fields,
 * so compare by this and not by identity, for example to find out whether a
 * text changed since it was stored.
 */
export function isSameStoredValue(
  options: Readonly<{ left: unknown; right: unknown }>,
): boolean {
  return JSON.stringify(options.left) === JSON.stringify(options.right);
}
