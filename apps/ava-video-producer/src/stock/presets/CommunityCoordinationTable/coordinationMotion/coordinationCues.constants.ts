/**
 * The frames on which the parts of the story start and end. They hold under
 * every theme: a theme's curves shape the motion between two of them, but
 * never when it arrives. Only the light follows the theme's own lengths, as
 * far as its cues leave room for them.
 */
export const CUE = {
  /** The representative starts to reach for the request card. */
  reach: 28,

  /** The rod touches the card, and the chosen place starts to light up. */
  tap: 33,

  /** The rod leaves the card again. */
  letGo: 38,

  /** The representative is back at rest. */
  pointerRests: 47,

  /** The light on the chosen place is at its brightest, or earlier. */
  lit: 40,

  /** The light starts to fade. */
  dim: 48,

  /** The light is gone, or earlier. */
  dark: 60,

  /** The handler starts to walk over to the marker. */
  walkIn: 33,

  /** The handler stands under the marker and starts to raise the rod. */
  standBy: 40,

  /** The rod is all the way up beside the marker. */
  rodUp: 47,

  /** The rod has hold of the marker, which has not moved yet. */
  hold: 48,

  /** The marker is in the air from here on. */
  lift: 49,

  /** The marker touches down, and the row and the header change with it. */
  contact: 105,

  /** The rod has let go of the marker. */
  release: 106,

  /** The rod is down again, and the handler starts to step aside. */
  rodDown: 111,

  /** The handler is at rest. */
  rest: 115,
} as const;
