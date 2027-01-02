import { prop } from "@avandar/utils";
import { useBlocker, useRouter } from "@tanstack/react-router";
import { useCallback, useEffect, useRef } from "react";
import { SavedPageSignOutGuard } from "@/lib/auth/SavedPageSignOutGuard";
import { saveBeforeLeaving } from "./saveBeforeLeaving";
import type { LeaveSaveCancellation } from "./saveBeforeLeaving";
import type { GuardOptionsRef, QuestionState } from "./useGuardUnsavedPage";
import type { RefObject } from "react";

type Choice = Awaited<ReturnType<QuestionState["ask"]>>;

type NavigationGuardOptions = {
  latest: GuardOptionsRef;
  isActive: boolean;
  guardSignOut: boolean;
  questionState: QuestionState;
};

type NavigationAttemptOptions = {
  latest: GuardOptionsRef;
  mounted: QuestionState["mounted"];
  pending: QuestionState["pending"];
  navigationPending: RefObject<boolean>;
  cancellation: LeaveSaveCancellation;
  ask: QuestionState["ask"];
  finishPictureLeave: () => void;
  askAboutHeldVersions: () => Promise<Choice>;
};

type ShouldStayAfterSaveOptions = Pick<
  NavigationAttemptOptions,
  "latest" | "mounted" | "cancellation" | "ask" | "finishPictureLeave"
> & {
  result: Awaited<ReturnType<typeof saveBeforeLeaving>>;
};

function _getConfirmedSave(
  options: Readonly<Pick<ShouldStayAfterSaveOptions, "result" | "latest">>,
): ShouldStayAfterSaveOptions["result"] {
  const { result, latest } = options;
  return result?.status === "saved" &&
    latest.current.saving.getSnapshot().status !== "saved"
    ? undefined
    : result;
}

async function _shouldStayAfterSave(
  options: Readonly<ShouldStayAfterSaveOptions>,
): Promise<"stay" | "leave" | "continue"> {
  const { latest, mounted, cancellation, ask, finishPictureLeave } = options;
  const result = _getConfirmedSave(options);
  if (result?.status === "stale") {
    latest.current.holdCurrentVersion();
    return "continue";
  }
  if (result?.status !== "saved") {
    const choice = await ask({
      question: { kind: "unsaved" },
      scope: "navigation",
    });
    return choice === "stay" ? "stay" : "continue";
  }
  const count =
    latest.current.saving.getSnapshot().status === "saved"
      ? latest.current.pictures.getWorkingCount()
      : 0;
  if (count <= 0) {
    return "continue";
  }
  const choice = await ask({
    question: { kind: "pictures", count },
    scope: "navigation",
  });
  if (choice === "stay" || !mounted.current) {
    return "stay";
  }
  // A completed upload may have changed the document while the prompt was open.
  try {
    await saveBeforeLeaving({
      latest,
      mounted,
      cancellation,
      skipPictureWait: true,
    });
  } finally {
    finishPictureLeave();
  }
  return mounted.current ? "leave" : "stay";
}

function _hasUnsettledVersions(options: {
  choice: Choice;
  latest: GuardOptionsRef;
}): boolean {
  return (
    options.choice === "stay" ||
    options.latest.current.heldVersions.versions.length > 0
  );
}

async function _shouldBlockNavigation(
  options: Readonly<NavigationAttemptOptions>,
): Promise<boolean> {
  const { latest, mounted, pending, navigationPending, askAboutHeldVersions } =
    options;
  if (!mounted.current || pending.current || navigationPending.current) {
    return true;
  }
  navigationPending.current = true;
  let unlockPage: (() => void) | undefined;
  try {
    unlockPage = latest.current.lockPage();
    const heldChoice = await askAboutHeldVersions();
    if (_hasUnsettledVersions({ choice: heldChoice, latest })) {
      return true;
    }
    if (latest.current.saving.getSnapshot().status === "stale") {
      // The on-screen version was among the held versions just settled.
      return false;
    }
    const result = await saveBeforeLeaving(options);
    if (!mounted.current) {
      return true;
    }
    const choice = await _shouldStayAfterSave({ ...options, result });
    if (choice !== "continue") {
      return choice === "stay";
    }
    // A background save may have found another conflict during the question.
    const finalHeldChoice = await askAboutHeldVersions();
    return _hasUnsettledVersions({ choice: finalHeldChoice, latest });
  } finally {
    unlockPage?.();
    navigationPending.current = false;
  }
}

function useLeaveSaveCancellation(isActive: boolean): LeaveSaveCancellation {
  const cancellation = useRef<LeaveSaveCancellation>({}).current;
  const cancelSaveOnCleanup = () => {
    return () => {
      return cancellation.cancel?.();
    };
  };
  useEffect(cancelSaveOnCleanup, [cancellation, isActive]);
  return cancellation;
}

function useFinishPictureLeave(questionState: QuestionState): () => void {
  const { mounted, setQuestion, setError, setIsFinishing } = questionState;
  return useCallback(() => {
    if (mounted.current) {
      setQuestion(undefined);
      setError(undefined);
      setIsFinishing(false);
    }
  }, [mounted, setQuestion, setError, setIsFinishing]);
}

function useNavigationAttempt(
  options: Readonly<Omit<NavigationGuardOptions, "guardSignOut">>,
): {
  navigationPending: RefObject<boolean>;
  shouldBlockFn: () => Promise<boolean>;
} {
  const { latest, questionState, isActive } = options;
  const { mounted, pending, ask } = questionState;
  const finishPictureLeave = useFinishPictureLeave(questionState);
  const navigationPending = useRef(false);
  const cancellation = useLeaveSaveCancellation(isActive);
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
      cancellation,
      ask,
      finishPictureLeave,
      askAboutHeldVersions,
    });
  }, [
    ask,
    askAboutHeldVersions,
    cancellation,
    finishPictureLeave,
    latest,
    mounted,
    pending,
  ]);
  return { navigationPending, shouldBlockFn };
}

/** Registers the navigation and sign-out checks for useGuardUnsavedPage. */
export function useNavigationGuard(
  options: Readonly<NavigationGuardOptions>,
): RefObject<boolean> {
  const { latest, isActive, guardSignOut } = options;
  const router = useRouter();
  const { navigationPending, shouldBlockFn } = useNavigationAttempt(options);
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
