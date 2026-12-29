import { FACT_KINDS, type FactKind } from "./getCustodyLayoutFromInput";
import type { Input } from "./ColdChainCustody.schema";

type Checkpoint = Input["crates"][number]["checkpoints"][number];

/**
 * The facts of one stop that are still open, for `CustodyExceptionOutlines`:
 * a record that is flagged or missing, an acknowledgement that is missing, a
 * seal that is broken or was not recorded. Neighbors share a run, so they
 * share an outline. A hidden fact is in none.
 */
export function getExceptionRunsFromCheckpoint({
  checkpoint,
  showMonitoring,
}: Readonly<{
  checkpoint: Checkpoint;
  showMonitoring: boolean;
}>): FactKind[][] {
  const isOpen: Record<FactKind, boolean> = {
    monitoring: showMonitoring && checkpoint.state !== "logged",
    acknowledgement: !checkpoint.acknowledged,
    seal: checkpoint.seal !== "intact",
  };
  return FACT_KINDS.reduce<FactKind[][]>((runs, kind, index) => {
    if (!isOpen[kind]) {
      return runs;
    }
    const hasOpenNeighbor = index > 0 && isOpen[FACT_KINDS[index - 1]];
    return hasOpenNeighbor
      ? [...runs.slice(0, -1), [...runs[runs.length - 1], kind]]
      : [...runs, [kind]];
  }, []);
}
