import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { match } from "ts-pattern";
import { runRegionModelAssist } from "../runRegionModelAssist/runRegionModelAssist";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { AssistStatus } from "../PdfRegionCard";
import type { RegionAssistSkipReason } from "../runRegionModelAssist/runRegionModelAssist";
import type {
  ExtractedTable,
  PageGeometry,
  PdfRegion,
} from "@/workers/pdfSniff/pdfSniff.types";

type UsePdfRegionAssistInput = {
  pages: readonly PageGeometry[];
  workspaceId: Workspace.Id;
  userId: string | undefined;
  onAssistApplied: (result: {
    table: ExtractedTable;
    llmModel: string;
  }) => void;
};

type AssistCopy = {
  signInRequired: string;
  unreachable: string;
  skipMessage: (reason: RegionAssistSkipReason) => string;
  addedRows: (outcome: Readonly<{ addedRowCount: number }>) => string;
};

function useAssistCopy(): AssistCopy {
  const { t } = useLingui();
  return {
    signInRequired: t`You need to be signed in to ask the assistant. Kept the rule-based results.`,
    unreachable: t`Could not reach the assistant. Kept the rule-based results.`,
    addedRows: (outcome) => {
      return t`Added ${outcome.addedRowCount} rows from the assistant. Check them before saving.`;
    },
    skipMessage: (reason) => {
      return match(reason)
        .with("region_not_on_page", () => {
          return t`That region is not on a page we read. Kept the rule-based results.`;
        })
        .with("no_text", () => {
          return t`There is no text in this region to send. Kept the rule-based results.`;
        })
        .with("consent_declined", () => {
          return t`Kept the rule-based results.`;
        })
        .with("empty_model_response", () => {
          return t`The assistant read nothing we could use. Kept the rule-based results.`;
        })
        .exhaustive();
    },
  };
}

type ExecuteRegionAssistOptions = {
  input: UsePdfRegionAssistInput;
  region: PdfRegion;
  ruleTable: ExtractedTable;
  copy: AssistCopy;
  setStatus: (regionId: string, status: AssistStatus) => void;
};

async function _executeRegionAssist(
  options: ExecuteRegionAssistOptions,
): Promise<void> {
  const { input, region, ruleTable, copy, setStatus } = options;
  if (input.userId === undefined) {
    setStatus(region.id, { isRunning: false, message: copy.signInRequired });
    return;
  }
  setStatus(region.id, { isRunning: true });
  try {
    const outcome = await runRegionModelAssist({
      pages: input.pages,
      region,
      ruleTable,
      workspaceId: input.workspaceId,
      userId: input.userId,
    });
    if (outcome.kind === "skipped") {
      setStatus(region.id, {
        isRunning: false,
        message: copy.skipMessage(outcome.reason),
      });
      return;
    }
    input.onAssistApplied({ table: outcome.table, llmModel: outcome.llmModel });
    setStatus(region.id, {
      isRunning: false,
      message: copy.addedRows(outcome),
    });
  } catch {
    setStatus(region.id, { isRunning: false, message: copy.unreachable });
  }
}

/** Runs model-assisted extraction for a region and tracks status messages. */
export function usePdfRegionAssist(input: UsePdfRegionAssistInput): {
  assistStatuses: Readonly<Record<string, AssistStatus>>;
  onAssist: (region: PdfRegion, ruleTable: ExtractedTable) => Promise<void>;
} {
  const copy = useAssistCopy();
  const [assistStatuses, setAssistStatuses] = useState<
    Readonly<Record<string, AssistStatus>>
  >({});

  const setStatus = (regionId: string, status: AssistStatus): void => {
    setAssistStatuses((current) => {
      return { ...current, [regionId]: status };
    });
  };

  return {
    assistStatuses,
    onAssist: (region, ruleTable) => {
      return _executeRegionAssist({
        input,
        region,
        ruleTable,
        copy,
        setStatus,
      });
    },
  };
}
