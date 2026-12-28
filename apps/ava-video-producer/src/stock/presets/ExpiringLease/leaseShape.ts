/** The dock center shared by the lease route and the dock's paint. */
export const LEASE_POOL = {
  /** Dock center on the horizontal axis. */
  x: 480,
  /** Dock center on the vertical axis. */
  y: 430,
} as const;

/** First frame showing the neutral pool and the empty participant sockets. */
export const LEASE_SETUP = 12;
/** First frame showing the token on its route to the participant. */
export const LEASE_DEPARTURE = 22;
