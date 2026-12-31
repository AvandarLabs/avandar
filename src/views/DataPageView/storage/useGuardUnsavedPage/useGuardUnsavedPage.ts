import { useCallback, useEffect, useRef, useState } from "react";
import { useCopyChoices } from "./useCopyChoices";
import { useNavigationGuard } from "./useNavigationGuard";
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

type DialogOptions = {
  latest: GuardOptionsRef;
  questionState: QuestionState;
  copyChoices: ReturnType<typeof useCopyChoices>;
};

type DialogActions = Pick<
  ComponentProps<typeof LeavePageDialog>,
  "onStay" | "onKeep" | "onDelete" | "onLeave"
>;

function _buildDialogActions(
  options: Readonly<DialogOptions>,
): DialogActions {
  const { latest, questionState, copyChoices } = options;
  const { question, finish, setIsFinishing } = questionState;
  const { onKeep, working } = copyChoices;
  return {
    onStay: () => {
      finish("stay");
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
        finish("leave", true);
        return;
      }
      finish("leave");
    },
  };
}

function _buildDialogProps(
  options: Readonly<DialogOptions>,
): ComponentProps<typeof LeavePageDialog> {
  const { latest, questionState, copyChoices } = options;
  const { question, error, mounted, pending, setIsDialogActive, isFinishing } =
    questionState;
  return {
    question,
    canCopy:
      latest.current.saving.getSnapshot().status !== "refused" &&
      latest.current.heldVersions.canCopy,
    isWorking: copyChoices.isWorking || isFinishing,
    isFinalizingPictures: isFinishing,
    error,
    onExitTransitionEnd: () => {
      if (mounted.current && !pending.current) {
        setIsDialogActive(false);
      }
    },
    ..._buildDialogActions(options),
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
