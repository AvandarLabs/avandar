const runningUploads = new Set<Promise<unknown>>();

/**
 * Tracks uploads, conversions and map saves so an update does not interrupt
 * background work that can finish in this tab.
 */
export const UploadsInProgress = {
  /** Counts `upload` as running until it settles, and returns it unchanged. */
  track: <Result>(upload: Promise<Result>): Promise<Result> => {
    runningUploads.add(upload);
    const forget = () => {
      runningUploads.delete(upload);
    };
    upload.then(forget, forget);
    return upload;
  },
  /** Whether at least one tracked upload has not settled yet. */
  hasAny: (): boolean => {
    return runningUploads.size > 0;
  },
};
