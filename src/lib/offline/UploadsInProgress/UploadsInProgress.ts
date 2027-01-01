const runningUploads = new Set<Promise<unknown>>();

/**
 * Tracks work such as uploads, map saves and job cancellations so an
 * automatic update can wait for this tab to finish it.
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
