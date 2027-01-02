const PHONE_SCREEN_LIMIT = 600;

/**
 * Whether the current device is primarily touch-operated with a phone-sized
 * screen.
 */
export function isPhone(): boolean {
  const { width, height } = window.screen;
  return (
    window.matchMedia("(pointer: coarse)").matches &&
    Math.min(width, height) < PHONE_SCREEN_LIMIT
  );
}
