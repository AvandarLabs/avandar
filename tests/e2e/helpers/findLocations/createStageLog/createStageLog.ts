/** How long each named stage of a test took. Holds no other detail. */
export type StageLog = Readonly<{
  /** Runs one stage and records the time it took, whether or not it failed. */
  time: <T>(name: string, runStage: () => Promise<T>) => Promise<T>;

  /** One line per stage, newest first, so the one that failed leads. */
  toLines: () => readonly string[];
}>;

type Stage = {
  name: string;
  startedAt: number;
  endedAt: number | undefined;
  hasFailed: boolean;
};

function _toLine(stage: Readonly<Stage>): string {
  const ms = Math.round((stage.endedAt ?? performance.now()) - stage.startedAt);
  const outcome =
    stage.endedAt === undefined
      ? ", unfinished"
      : stage.hasFailed
        ? ", failed"
        : "";
  return `${stage.name}: ${ms} ms${outcome}`;
}

/** Creates an empty stage log. */
export function createStageLog(): StageLog {
  const stages: Stage[] = [];
  return {
    time: async (name, runStage) => {
      const stage: Stage = {
        name,
        startedAt: performance.now(),
        endedAt: undefined,
        hasFailed: false,
      };
      stages.push(stage);
      try {
        return await runStage();
      } catch (error) {
        stage.hasFailed = true;
        throw error;
      } finally {
        stage.endedAt = performance.now();
      }
    },
    toLines: () => {
      return stages.map(_toLine).toReversed();
    },
  };
}
