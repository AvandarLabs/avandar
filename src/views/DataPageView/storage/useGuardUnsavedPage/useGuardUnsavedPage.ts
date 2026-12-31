import { prop } from "@avandar/utils";
import { useBlocker, useRouter } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { SavedPageSignOutGuard } from "@/lib/auth/SavedPageSignOutGuard";
import { useCopyChoices } from "./useCopyChoices";
import type { LeavePageDialog, LeavePageQuestion } from "./LeavePageDialog";
import type { CopiedDataPage } from "@/clients/dataPages/drafts/copyDataPage/copyDataPage";
import type { PictureUploads } from "@/views/DataPageView/pictures/PictureUploads/PictureUploads";
import type { HeldVersions } from "@/views/DataPageView/storage/HeldVersions/useHeldVersions";
import type { DataPageSaving } from "@/views/DataPageView/storage/useDataPageSaving/useDataPageSaving";
import type {
  ComponentProps,
  Dispatch,
  RefObject,
  SetStateAction,
} from "react";

/** Stored copies the route can offer to open after a leave or close choice. */
export type SavedHeldVersion = CopiedDataPage & { name: string };

const LEAVE_LIMIT_MS = 2000;
type Choice = "stay" | "leave";
type QuestionScope = "row" | "navigation";
type PendingQuestion = {
  scope: QuestionScope;
  promise: Promise<Choice>;
  resolve: (choice: Choice) => void;
};

type UseGuardUnsavedPageOptions = {
  saving: DataPageSaving;
  pictures: Pick<
    PictureUploads,
    "getWorkingCount" | "waitUntilIdle" | "subscribe"
  >;
  heldVersions: HeldVersions;
  isActive?: boolean;
  guardSignOut?: boolean;
  onCopiesSaved?: (copies: SavedHeldVersion[]) => void;
  holdCurrentVersion: () => void;
  lockPage: () => () => void;
};

type QuestionActions = {
  ask: (options: {
    question: LeavePageQuestion;
    scope: QuestionScope;
  }) => Promise<Choice>;
  finish: (choice: Choice, keepOpen?: boolean) => void;
};

type QuestionSlots = {
  mounted: RefObject<boolean>;
  pending: RefObject<PendingQuestion | undefined>;
  setQuestion: Dispatch<SetStateAction<LeavePageQuestion | undefined>>;
  setIsDialogActive: Dispatch<SetStateAction<boolean>>;
  setError: Dispatch<SetStateAction<string | undefined>>;
};

/** Tracks the leave dialog and its current question for the copy choices. */
export type QuestionState = QuestionSlots &
  QuestionActions & {
    question: LeavePageQuestion | undefined;
    isDialogActive: boolean;
    error: string | undefined;
    isFinishing: boolean;
    setIsFinishing: Dispatch<SetStateAction<boolean>>;
  };

function useQuestionActions(slots: Readonly<QuestionSlots>): QuestionActions {
  const { mounted, pending, setQuestion, setIsDialogActive, setError } = slots;
  const finish = useCallback(
    (choice: Choice, keepOpen = false) => {
      pending.current?.resolve(choice);
      pending.current = undefined;
      if (mounted.current && !keepOpen) {
        setQuestion(undefined);
        setError(undefined);
      }
    },
    [pending, mounted, setQuestion, setError],
  );
  const ask = useCallback(
    (nextQuestion: { question: LeavePageQuestion; scope: QuestionScope }) => {
      if (!mounted.current || pending.current) {
        // Consent belongs to exactly one row or navigation attempt.
        return Promise.resolve<Choice>("stay");
      }
      const request = Promise.withResolvers<Choice>();
      pending.current = { ...request, scope: nextQuestion.scope };
      setError(undefined);
      setIsDialogActive(true);
      setQuestion(nextQuestion.question);
      return request.promise;
    },
    [mounted, pending, setError, setIsDialogActive, setQuestion],
  );
  return { ask, finish };
}

function useQuestionState(isActive: boolean): QuestionState {
  const mounted = useRef(true);
  const pending = useRef<PendingQuestion | undefined>(undefined);
  const [question, setQuestion] = useState<LeavePageQuestion>();
  const [isDialogActive, setIsDialogActive] = useState(false);
  const [error, setError] = useState<string>();
  const [isFinishing, setIsFinishing] = useState(false);
  useEffect(
    function resetLeaveQuestion() {
      mounted.current = isActive;
      if (!isActive) {
        setQuestion(undefined);
        setIsDialogActive(false);
        setIsFinishing(false);
        setError(undefined);
      }
      return () => {
        mounted.current = false;
        pending.current?.resolve("stay");
        pending.current = undefined;
      };
    },
    [isActive],
  );
  const slots = { mounted, pending, setQuestion, setIsDialogActive, setError };
  const actions = useQuestionActions(slots);
  return {
    ...slots,
    ...actions,
    question,
    isDialogActive,
    error,
    isFinishing,
    setIsFinishing,
  };
}

/** Gives asynchronous guard actions the latest editor and account state. */
export type GuardOptionsRef = RefObject<Readonly<UseGuardUnsavedPageOptions>>;

async function _saveBeforeLeaving(
  options: Readonly<{
    latest: GuardOptionsRef;
    mounted: RefObject<boolean>;
    picturesOnly?: boolean;
    cancel: RefObject<(() => void) | undefined>;
  }>,
): Promise<Awaited<ReturnType<DataPageSaving["saveNow"]>> | undefined> {
  const { latest, mounted, cancel } = options;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let waiting = true;
  const timeout = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => {
      waiting = false;
      resolve(undefined);
    }, LEAVE_LIMIT_MS);
  });
  const saveLatest = async () => {
    let result = await latest.current.saving.saveNow();
    // A stored request can still have newer edits waiting in the saver.
    while (
      waiting &&
      mounted.current &&
      result.status === "saved" &&
      latest.current.saving.getSnapshot().status !== "saved"
    ) {
      result = await latest.current.saving.saveNow();
    }
    return result;
  };
  let saved: Awaited<ReturnType<DataPageSaving["saveNow"]>> | undefined;
  let wake: (() => void) | undefined;
  let changed = false;
  const shouldWait =
    !options.picturesOnly &&
    latest.current.saving.getSnapshot().status !== "refused";
  const unsubscribe = shouldWait
    ? latest.current.pictures.subscribe(() => {
        changed = true;
        wake?.();
      })
    : () => {};
  const work = async () => {
    saved = await saveLatest();
    while (
      shouldWait &&
      waiting &&
      mounted.current &&
      saved.status === "saved"
    ) {
      if (changed) {
        changed = false;
        if (latest.current.saving.getSnapshot().status !== "saved") {
          saved = await saveLatest();
          continue;
        }
      }
      if (latest.current.pictures.getWorkingCount() === 0) {
        return saved;
      }
      await new Promise<void>((resolve) => {
        wake = resolve;
      });
      wake = undefined;
    }
    return saved;
  };
  const cancelled = new Promise<undefined>((resolve) => {
    cancel.current = () => {
      return resolve(undefined);
    };
  });
  const result = await Promise.race([work(), timeout, cancelled]);
  cancel.current = undefined;
  waiting = false;
  unsubscribe();
  wake?.();
  clearTimeout(timer);
  return (
    result ??
    (saved?.status === "saved" &&
    latest.current.saving.getSnapshot().status === "saved"
      ? saved
      : undefined)
  );
}

type NavigationGuardOptions = {
  latest: GuardOptionsRef;
  mounted: RefObject<boolean>;
  pending: RefObject<PendingQuestion | undefined>;
  navigationPending: RefObject<boolean>;
  cancel: RefObject<(() => void) | undefined>;
  ask: QuestionActions["ask"];
  finishPictureLeave: () => void;
  askAboutHeldVersions: () => Promise<Choice>;
};

type ShouldStayAfterSaveOptions = {
  result: Awaited<ReturnType<DataPageSaving["saveNow"]>> | undefined;
  latest: GuardOptionsRef;
  mounted: RefObject<boolean>;
  cancel: RefObject<(() => void) | undefined>;
  ask: QuestionActions["ask"];
  finishPictureLeave: () => void;
};

async function _shouldStayAfterSave(
  options: Readonly<ShouldStayAfterSaveOptions>,
): Promise<"stay" | "leave" | "continue"> {
  const { latest, mounted, cancel, ask, finishPictureLeave } = options;
  const result =
    options.result?.status === "saved" &&
    latest.current.saving.getSnapshot().status !== "saved"
      ? undefined
      : options.result;
  if (result?.status === "stale") {
    latest.current.holdCurrentVersion();
  } else if (result?.status !== "saved") {
    const choice = await ask({
      question: { kind: "unsaved" },
      scope: "navigation",
    });
    if (choice === "stay") {
      return "stay";
    }
  }
  if (
    result?.status === "saved" &&
    latest.current.saving.getSnapshot().status === "saved"
  ) {
    const count = latest.current.pictures.getWorkingCount();
    if (count > 0) {
      const choice = await ask({
        question: { kind: "pictures", count },
        scope: "navigation",
      });
      if (choice === "stay" || !mounted.current) {
        return "stay";
      }
      // A completed upload may have changed the document while the question was
      // open.
      try {
        await _saveBeforeLeaving({
          latest,
          mounted,
          cancel,
          picturesOnly: true,
        });
      } finally {
        finishPictureLeave();
      }
      return mounted.current ? "leave" : "stay";
    }
  }
  return "continue";
}

async function _shouldBlockNavigation(
  options: Readonly<NavigationGuardOptions>,
): Promise<boolean> {
  const {
    latest,
    mounted,
    pending,
    navigationPending,
    cancel,
    ask,
    finishPictureLeave,
    askAboutHeldVersions,
  } = options;
  if (!mounted.current || pending.current || navigationPending.current) {
    return true;
  }
  navigationPending.current = true;
  let unlockPage: (() => void) | undefined;
  try {
    unlockPage = latest.current.lockPage();
    const heldChoice = await askAboutHeldVersions();
    if (
      heldChoice === "stay" ||
      latest.current.heldVersions.versions.length > 0
    ) {
      return true;
    }
    if (latest.current.saving.getSnapshot().status === "stale") {
      // The on-screen version was among the held versions just settled.
      return false;
    }
    const result = await _saveBeforeLeaving({ latest, mounted, cancel });
    if (!mounted.current) {
      return true;
    }
    const choice = await _shouldStayAfterSave({
      result,
      latest,
      mounted,
      cancel,
      ask,
      finishPictureLeave,
    });
    if (choice !== "continue") {
      return choice === "stay";
    }
    // A background save may have found another conflict during the question.
    const finalHeldChoice = await askAboutHeldVersions();
    return (
      finalHeldChoice === "stay" ||
      latest.current.heldVersions.versions.length > 0
    );
  } finally {
    unlockPage?.();
    navigationPending.current = false;
  }
}

function useNavigationGuard(
  options: Readonly<{
    latest: GuardOptionsRef;
    questionState: QuestionState;
    isActive: boolean;
    guardSignOut: boolean;
  }>,
): RefObject<boolean> {
  const { latest, isActive, questionState, guardSignOut } = options;
  const router = useRouter();
  const { mounted, pending, ask, setQuestion, setError, setIsFinishing } =
    questionState;
  const finishPictureLeave = useCallback(() => {
    if (mounted.current) {
      setQuestion(undefined);
      setError(undefined);
      setIsFinishing(false);
    }
  }, [mounted, setQuestion, setError, setIsFinishing]);
  const navigationPending = useRef(false);
  const cancel = useRef<(() => void) | undefined>(undefined);
  useEffect(() => {
    return () => {
      cancel.current?.();
    };
  }, [isActive]);
  const askAboutHeldVersions = useCallback(() => {
    const ids = latest.current.heldVersions.versions.map(prop("id"));
    return ids.length === 0
      ? Promise.resolve<Choice>("leave")
      : ask({ question: { kind: "held", ids }, scope: "navigation" });
  }, [ask, latest]);
  const shouldBlockFn = useCallback(async () => {
    return _shouldBlockNavigation({
      latest,
      mounted,
      pending,
      navigationPending,
      cancel,
      ask,
      finishPictureLeave,
      askAboutHeldVersions,
    });
  }, [ask, askAboutHeldVersions, finishPictureLeave, latest, mounted, pending]);
  const enableBeforeUnload = useCallback(() => {
    return (
      latest.current.heldVersions.versions.length > 0 ||
      latest.current.pictures.getWorkingCount() > 0
    );
  }, [latest]);
  useBlocker({ shouldBlockFn, enableBeforeUnload, disabled: !isActive });
  useEffect(
    function registerSignOutGuard() {
      if (isActive && guardSignOut) {
        return SavedPageSignOutGuard.register(router, shouldBlockFn);
      }
      return undefined;
    },
    [router, isActive, guardSignOut, shouldBlockFn],
  );
  return navigationPending;
}

function _buildDialogProps(
  options: Readonly<{
    latest: GuardOptionsRef;
    questionState: QuestionState;
    copyChoices: ReturnType<typeof useCopyChoices>;
  }>,
): ComponentProps<typeof LeavePageDialog> {
  const { latest, questionState, copyChoices } = options;
  const {
    question,
    error,
    mounted,
    pending,
    setIsDialogActive,
    finish,
    isFinishing,
    setIsFinishing,
  } = questionState;
  const { onKeep, working, isWorking } = copyChoices;
  return {
    question,
    canCopy:
      latest.current.saving.getSnapshot().status !== "refused" &&
      latest.current.heldVersions.canCopy,
    isWorking: isWorking || isFinishing,
    isFinalizingPictures: isFinishing,
    error,
    onExitTransitionEnd: () => {
      if (mounted.current && !pending.current) {
        setIsDialogActive(false);
      }
    },
    onStay: () => {
      return finish("stay");
    },
    onKeep: () => {
      void onKeep();
    },
    onDelete: () => {
      if (question?.kind === "held" && !working.current) {
        question.ids.forEach(latest.current.heldVersions.drop);
        finish("leave");
      }
    },
    onLeave: () => {
      if (question?.kind === "pictures") {
        setIsFinishing(true);
        return finish("leave", true);
      }
      return finish("leave");
    },
  };
}

/** Saves before navigation and asks before any held version can be lost. */
export function useGuardUnsavedPage(
  options: Readonly<UseGuardUnsavedPageOptions>,
): {
  dialogProps: ComponentProps<typeof LeavePageDialog>;
  askToDrop: (id: string) => void;
  isDialogActive: boolean;
} {
  const { isActive = true } = options;
  const latest = useRef(options);
  latest.current = options;
  const questionState = useQuestionState(isActive);
  const navigationPending = useNavigationGuard({
    latest,
    questionState,
    isActive,
    guardSignOut: options.guardSignOut === true,
  });
  const copyChoices = useCopyChoices({ latest, questionState });
  return {
    isDialogActive: questionState.isDialogActive,
    askToDrop: (id) => {
      if (!navigationPending.current) {
        void questionState.ask({
          question: { kind: "held", ids: [id] },
          scope: "row",
        });
      }
    },
    dialogProps: _buildDialogProps({ latest, questionState, copyChoices }),
  };
}
