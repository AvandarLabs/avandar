/** The frames on which each step of the change of classes happens. */
export const CLASS_BREAK_CUES = {
  /** The headings are fully there, whatever tempo the theme has. */
  openEnd: 11,
  /** The first zone, the ruler and the schemes appear. */
  scene: 12,
  /** The last zone appears at the latest. */
  zoneLast: 34,
  /** All of them are fully there, and the first scheme is current. */
  sceneEnd: 46,
  /** The border sets out from the first scheme. */
  leave: 47,
  /** It is exactly half way. */
  half: 84,
  /** It is at the border of the second scheme. */
  arrive: 101,
  /** The second scheme is current. */
  latch: 102,
} as const;
