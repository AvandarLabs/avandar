import { prop } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { useRef, useState } from "react";
import { makeCopyNameAndTitleFromTitle } from "@/clients/dataPages/drafts/makeCopyNameAndTitleFromTitle/makeCopyNameAndTitleFromTitle";
import { Logger } from "@/utils/Logger";
import { getCopyFailureMessageDescriptorFromError } from "@/views/DataPageView/storage/HeldVersions/getCopyFailureMessageDescriptorFromError";
import type { LeavePageQuestion } from "./LeavePageDialog";
import type {
  GuardOptionsRef,
  QuestionState,
  SavedHeldVersion,
} from "./useGuardUnsavedPage";
import type { I18n } from "@lingui/core";
import type { RefObject } from "react";

function _copyHeldVersions(
  options: Readonly<{
    ids: readonly string[];
    latest: GuardOptionsRef;
    i18n: I18n;
  }>,
): Promise<Array<PromiseSettledResult<SavedHeldVersion>>> {
  const { ids, latest, i18n } = options;
  return Promise.allSettled(
    ids.map(async (id) => {
      const version = latest.current.heldVersions.versions.find((held) => {
        return held.id === id;
      });
      const { name } = makeCopyNameAndTitleFromTitle({
        translate: (message) => {
          return i18n._(message);
        },
        title: version?.document.header.title ?? "",
      });
      const dataPageId = await latest.current.heldVersions.keepAsCopy(id);
      return { dataPageId, name };
    }),
  );
}

function _summarizeCopyResults(
  results: ReadonlyArray<PromiseSettledResult<SavedHeldVersion>>,
): {
  failed: PromiseRejectedResult[];
  saved: SavedHeldVersion[];
} {
  const failed = results.filter((result) => {
    return result.status === "rejected";
  });
  failed.forEach((failure) => {
    return Logger.error(failure.reason, {
      devMsg: "A held page version could not be copied",
    });
  });
  const saved = results.flatMap((result) => {
    return result.status === "fulfilled" ? [result.value] : [];
  });
  return { failed, saved };
}

type CopyResultOptions = {
  failed: PromiseRejectedResult[];
  question: Extract<LeavePageQuestion, { kind: "held" }>;
  latest: GuardOptionsRef;
  questionState: QuestionState;
  i18n: I18n;
};

function _finishCopyChoice(options: Readonly<CopyResultOptions>): void {
  const { failed, question, latest, questionState, i18n } = options;
  const { setQuestion, setError, finish } = questionState;
  if (failed.length > 0) {
    setError(
      i18n._(getCopyFailureMessageDescriptorFromError(failed[0]!.reason)),
    );
    const remaining = latest.current.heldVersions.versions.map(prop("id"));
    setQuestion({
      kind: "held",
      ids: question.ids.filter((id) => {
        return remaining.includes(id);
      }),
    });
    return;
  }
  finish("leave");
}

type ActiveCopyChoices = {
  onKeep: () => Promise<void>;
  working: RefObject<boolean>;
  isWorking: boolean;
};

/** Copies held versions and resolves the dialog only after they are stored. */
export function useCopyChoices(
  options: Readonly<{
    latest: GuardOptionsRef;
    questionState: QuestionState;
  }>,
): ActiveCopyChoices {
  const { latest, questionState } = options;
  const { mounted, pending, question, setError } = questionState;
  const { i18n } = useLingui();
  const [isWorking, setIsWorking] = useState(false);
  const working = useRef(false);
  const onKeep = async () => {
    if (
      question?.kind !== "held" ||
      working.current ||
      !latest.current.heldVersions.canCopy
    ) {
      return;
    }
    const request = pending.current;
    working.current = true;
    setIsWorking(true);
    setError(undefined);
    const results = await _copyHeldVersions({
      ids: question.ids,
      latest,
      i18n,
    });
    working.current = false;
    const { failed, saved } = _summarizeCopyResults(results);
    if (!mounted.current) {
      return;
    }
    setIsWorking(false);
    if (saved.length > 0) {
      latest.current.onCopiesSaved?.(saved);
    }
    if (pending.current !== request) {
      return;
    }
    _finishCopyChoice({ failed, question, latest, questionState, i18n });
  };
  return { onKeep, working, isWorking };
}
