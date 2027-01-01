/** Controls the HTTP fixture exposed to editor integration tests. */
export type DraftFixtureState = {
  /** The document returned by draft reads. */
  documentJson: unknown;
  /** Whether the draft row can be read. */
  hasDraft: boolean;
  /** Whether GETs must use the cached response. */
  offline: boolean;
  /** Cached draft responses keyed by authorization and URL. */
  cache: Map<string, string>;
  /** HTTP requests captured in call order. */
  requests: Array<{
    url: URL;
    method: string;
    account: string;
    keepalive: boolean | undefined;
  }>;
  /** Emits the active account as a new authenticated session. */
  announceAccount: () => void;
  /** Whether the RPC accepts the current revision. */
  saveResult: "saved" | "stale";
  /** An optional barrier for opening the stored copy. */
  copyDraftRead: Promise<void> | undefined;
  /**
   * Lets a test delay or fail a network response for the preferred editor
   * GET.
   */
  beforePreferredRead: (() => Promise<void>) | undefined;
};

/** Controls the draft HTTP responses and keeps the current test's requests. */
export const draftFixtureState: DraftFixtureState = {
  documentJson: undefined,
  hasDraft: true,
  offline: false,
  cache: new Map(),
  requests: [],
  announceAccount: () => {},
  saveResult: "saved",
  copyDraftRead: undefined,
  beforePreferredRead: undefined,
};
