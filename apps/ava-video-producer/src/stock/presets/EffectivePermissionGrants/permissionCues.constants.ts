/** The frames on which each step of the calculation starts and stands. */
export const PERMISSION_CUES = {
  /** Grants enter on the lowest line, under their names. */
  enter: 12,
  /** All grants wait there. */
  enterEnd: 34,
  /** Grants rise to their own roles. */
  rise: 35,
  /** All grants stand at their roles. */
  riseEnd: 57,
  /** Each grant shows whether it counts, and if not, why. */
  judge: 58,
  /** All signs and reasons can be read. */
  judgeEnd: 69,
  /** Hidden grants start to go, and the best grants are marked. */
  trace: 70,
  /** Hidden grants are gone, and the line to the result sets out. */
  traceLine: 80,
  /** The line has reached the column of the result. */
  traceEnd: 97,
  /** The ring comes to the lowest line from its waiting place. */
  arrive: 88,
  /** The ring stands on the lowest line. */
  arriveEnd: 100,
  /** The ring climbs to the best role. */
  climb: 101,
  /** The ring rests, whatever tempo the theme has. */
  climbEnd: 129,
  /** One line compares the ring with the required mark. */
  compare: 130,
  /** The comparing line is whole. */
  compareEnd: 138,
  /** The verdict stands. */
  verdict: 139,
} as const;
