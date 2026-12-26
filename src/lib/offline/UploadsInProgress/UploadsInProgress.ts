const runningUploads = new Set<Promise<unknown>>();

/**
 * Knows whether this tab is still sending files, so that nothing reloads the
 * page under an upload.
 */
export const UploadsInProgress = {
  /**
   * Counts `upload` as running until it settles, and returns it unchanged.
   */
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
