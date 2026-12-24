/** Frame the first stage starts working on. */
export const FIRST_STAGE_ACTIVE = 44;
/** Frame the heading and the rail appear on. */
export const HEADING_CUE = 12;
/** Frame every entrance is over by, one frame before the first stage works. */
export const ENTRANCES_END = FIRST_STAGE_ACTIVE - 1;
/** Frames a transfer takes from its commit to the next stage's port. */
const CONTACT_AFTER_COMMIT = 6;
/** Frames a seated marker has at most to dissolve into the working stage. */
const LONGEST_RESOLVE = 4;
/** The frame each stage commits on, for every number of stages. */
const COMMIT_FRAMES: Readonly<Record<number, readonly number[]>> = {
  1: [72],
  2: [79, 121],
  3: [65, 93, 121],
  4: [58, 79, 100, 121],
};

/** What one stage is doing on a frame. */
export type StagePhase = "pending" | "active" | "complete";
/** One stage on a frame, with the frames its phase changes on. */
export type StageState = Readonly<{
  phase: StagePhase;
  /** Frame the stage starts working on. */
  activeFrom: number;
  /** Frame its check and the meter commit on. */
  commitsAt: number;
}>;
/** The one handoff in progress between two stages. */
export type StageTransfer = Readonly<{
  /** Index of the stage the marker leaves. */
  stageIndex: number;
  /** Frame the marker appears at the port it leaves. */
  departsAt: number;
  /** Frame the marker touches the next stage, which starts working on it. */
  contactsAt: number;
  /** Frame the seated marker has dissolved by. */
  endsAt: number;
}>;
/** Everything the stages, the connectors and the meter agree on in a frame. */
export type PipelineState = Readonly<{
  stages: readonly StageState[];
  completedCount: number;
  transfer: StageTransfer | undefined;
}>;

function _getStageState({
  frame,
  index,
  commits,
}: Readonly<{
  frame: number;
  index: number;
  commits: readonly number[];
}>): StageState {
  const activeFrom =
    index === 0
      ? FIRST_STAGE_ACTIVE
      : commits[index - 1] + CONTACT_AFTER_COMMIT;
  const commitsAt = commits[index];
  const phase =
    frame >= commitsAt
      ? "complete"
      : frame >= activeFrom
        ? "active"
        : "pending";
  return { phase, activeFrom, commitsAt };
}

/**
 * The one ordered state of `DataPipeline` on a frame. Its stages, connectors
 * and meter all read it, so a check, the meter's step and a handoff can never
 * disagree. At most one stage works and at most one marker travels.
 *
 * @param options.resolveFrames Frames the theme gives a small response, which
 *   the seated marker takes to dissolve.
 */
export function getPipelineStateFromFrame({
  frame,
  count,
  resolveFrames,
}: Readonly<{
  frame: number;
  count: number;
  resolveFrames: number;
}>): PipelineState {
  const commits = COMMIT_FRAMES[count];
  const stages = commits.map((_, index) => {
    return _getStageState({ frame, index, commits });
  });
  const transfer = commits
    .slice(0, -1)
    .map((commit, stageIndex) => {
      const contactsAt = commit + CONTACT_AFTER_COMMIT;
      return {
        stageIndex,
        departsAt: commit + 1,
        contactsAt,
        // The marker is always seen on its contact frame.
        endsAt:
          contactsAt + Math.max(1, Math.min(resolveFrames, LONGEST_RESOLVE)),
      };
    })
    .find(({ departsAt, endsAt }) => {
      return frame >= departsAt && frame < endsAt;
    });
  return {
    stages,
    transfer,
    completedCount: stages.filter(({ phase }) => {
      return phase === "complete";
    }).length,
  };
}
