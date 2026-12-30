import { useLingui } from "@lingui/react/macro";
import { useBlocker } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { makeCopyTitle } from "@/clients/dataPages/drafts/makeCopyTitle/makeCopyTitle";
import type { DataPage } from "$/models/DataPage/DataPage";
import { Logger } from "@/utils/Logger";
import { copyFailureMessage } from "@/views/DataPageView/storage/HeldVersions/copyFailureMessage";
import type { HeldVersions } from "@/views/DataPageView/storage/HeldVersions/useHeldVersions";
import type { DataPageSaving } from "@/views/DataPageView/storage/useDataPageSaving/useDataPageSaving";
import type { LeavePageDialog, LeavePageQuestion } from "./LeavePageDialog";
import type { ComponentProps } from "react";

/** Stored copies the route can offer to open after a leave or close choice. */
export type SavedHeldVersion = { dataPageId: DataPage.Id; name: string };

const LEAVE_LIMIT_MS = 2000;
type Choice = "stay" | "leave";
type QuestionScope = "row" | "navigation";
type PendingQuestion = {
  scope: QuestionScope;
  promise: Promise<Choice>;
  resolve: (choice: Choice) => void;
};

/** Saves before navigation and asks before any held version can be lost. */
export function useGuardUnsavedPage(options: Readonly<{
  saving: DataPageSaving;
  heldVersions: HeldVersions;
  isActive?: boolean;
  onCopiesSaved?: (copies: SavedHeldVersion[]) => void;
  holdCurrentVersion: () => void;
}>): { dialogProps: ComponentProps<typeof LeavePageDialog>; askToDrop: (id: string) => void; isDialogActive: boolean } {
  const { i18n } = useLingui();
  const { isActive = true } = options;
  const latest = useRef(options);
  latest.current = options;
  const mounted = useRef(true);
  const pending = useRef<PendingQuestion | undefined>(undefined);
  const navigationPending = useRef(false);
  const [question, setQuestion] = useState<LeavePageQuestion>();
  const [isDialogActive, setIsDialogActive] = useState(false);
  const [isWorking, setIsWorking] = useState(false);
  const [error, setError] = useState<string>();
  const working = useRef(false);
  useEffect(() => {
    mounted.current = isActive;
    if (!isActive) {
      setQuestion(undefined);
      setIsDialogActive(false);
      setError(undefined);
    }
    return () => {
      mounted.current = false;
      pending.current?.resolve("stay");
      pending.current = undefined;
    };
  }, [isActive]);
  const finish = useCallback((choice: Choice, close = true) => {
    pending.current?.resolve(choice);
    if (close) {
      pending.current = undefined;
    }
    if (mounted.current && close) {
      setQuestion(undefined);
      setError(undefined);
    }
  }, []);
  const ask = useCallback((next: { question: LeavePageQuestion; scope: QuestionScope }) => {
    if (!mounted.current || pending.current) {
      // Consent belongs to exactly one row or navigation attempt.
      return Promise.resolve<Choice>("stay");
    }
    const request = Promise.withResolvers<Choice>();
    pending.current = { ...request, scope: next.scope };
    setError(undefined);
    setIsDialogActive(true);
    setQuestion(next.question);
    return request.promise;
  }, []);
  const askAboutHeldVersions = useCallback(() => {
    const ids = latest.current.heldVersions.versions.map((version) => version.id);
    return ids.length === 0 ? Promise.resolve<Choice>("leave") : ask({ question: { kind: "held", ids }, scope: "navigation" });
  }, [ask]);
  const shouldBlockFn = useCallback(async () => {
    if (!mounted.current || pending.current || navigationPending.current) {
      return true;
    }
    navigationPending.current = true;
    try {
      const heldChoice = await askAboutHeldVersions();
      if (heldChoice === "stay" || latest.current.heldVersions.versions.length > 0) {
        return true;
      }
      if (latest.current.saving.status === "stale") {
        // The on-screen version was among the held versions just settled.
        return false;
      }
      let timer: ReturnType<typeof setTimeout> | undefined;
      let waiting = true;
      const timeout = new Promise<undefined>((resolve) => {
        timer = setTimeout(() => { waiting = false; resolve(undefined); }, LEAVE_LIMIT_MS);
      });
      const saveLatest = async () => {
        let result = await latest.current.saving.saveNow();
        // A stored request can still have newer edits waiting in the saver.
        while (waiting && mounted.current && result.status === "saved" && latest.current.saving.getSnapshot().status !== "saved") {
          result = await latest.current.saving.saveNow();
        }
        return result;
      };
      const result = await Promise.race([saveLatest(), timeout]);
      waiting = false;
      clearTimeout(timer);
      if (!mounted.current) {
        return true;
      }
      if (result?.status === "stale") {
        latest.current.holdCurrentVersion();
      } else if (result?.status !== "saved") {
        const choice = await ask({ question: { kind: "unsaved" }, scope: "navigation" });
        if (choice === "stay") {
          return true;
        }
      }
      // A background save may have found another conflict during the question.
      const finalHeldChoice = await askAboutHeldVersions();
      return finalHeldChoice === "stay" || latest.current.heldVersions.versions.length > 0;
    } finally {
      navigationPending.current = false;
    }
  }, [ask, askAboutHeldVersions]);
  const enableBeforeUnload = useCallback(() => latest.current.heldVersions.versions.length > 0, []);
  useBlocker({ shouldBlockFn, enableBeforeUnload, disabled: !isActive });
  const onKeep = async () => {
    if (question?.kind !== "held" || working.current || !latest.current.heldVersions.canCopy) {
      return;
    }
    const request = pending.current;
    working.current = true;
    setIsWorking(true);
    setError(undefined);
    const results = await Promise.allSettled(question.ids.map(async (id) => {
      const version = latest.current.heldVersions.versions.find((held) => held.id === id);
      const { name } = makeCopyTitle({
        translate: (message) => i18n._(message),
        title: version?.document.header.title ?? "",
      });
      const dataPageId = await latest.current.heldVersions.keepAsCopy(id);
      return { dataPageId, name };
    }));
    working.current = false;
    const failed = results.filter((result) => result.status === "rejected");
    failed.forEach((failure) => Logger.error(failure.reason, { devMsg: "A held page version could not be copied" }));
    if (!mounted.current) {
      return;
    }
    setIsWorking(false);
    const saved = results.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
    if (saved.length > 0) {
      latest.current.onCopiesSaved?.(saved);
    }
    if (pending.current !== request) {
      return;
    }
    if (failed.length > 0) {
      setError(i18n._(copyFailureMessage(failed[0]!.reason)));
      const remaining = latest.current.heldVersions.versions.map((version) => version.id);
      setQuestion({ kind: "held", ids: question.ids.filter((id) => remaining.includes(id)) });
      finish("stay", false);
      return;
    }
    finish("leave");
  };
  return {
    isDialogActive,
    askToDrop: (id) => {
      if (!navigationPending.current) {
        void ask({ question: { kind: "held", ids: [id] }, scope: "row" });
      }
    },
    dialogProps: {
      question,
      canCopy: options.heldVersions.canCopy,
      isWorking,
      error,
      onExitTransitionEnd: () => {
        if (mounted.current && !pending.current) {
          setIsDialogActive(false);
        }
      },
      onStay: () => finish("stay"),
      onKeep: () => { void onKeep(); },
      onDelete: () => {
        if (question?.kind === "held" && !working.current) {
          question.ids.forEach(latest.current.heldVersions.drop);
          finish("leave");
        }
      },
      onLeave: () => finish("leave"),
    },
  };
}
