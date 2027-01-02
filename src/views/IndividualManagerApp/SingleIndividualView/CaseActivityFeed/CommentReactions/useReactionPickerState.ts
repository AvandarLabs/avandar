import { useEffect, useRef, useState } from "react";
import type { CommentReaction } from "$/models/comments/CommentReaction/CommentReaction";
import type { KeyboardEvent } from "react";

/** How long the pointer rests on the reaction button to open the picker. */
const OPEN_DELAY_MS = 350;

/** How long a hover-opened picker waits for the pointer before closing. */
const CLOSE_DELAY_MS = 300;

type ReactionPickerState = {
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
  isOpenedByKeyboard: boolean;
  pick: (kind: CommentReaction.Kind) => void;
  onButtonMouseEnter: () => void;
  onButtonKeyDown: (event: KeyboardEvent) => void;
  onPointerEnterPicker: () => void;
  onPointerLeave: () => void;
};

type PickerTimer = {
  clear: () => void;
  schedule: (callback: () => void, delayMs: number) => void;
};

type PickerActionOptions = {
  timer: PickerTimer;
  isOpenedByKeyboard: boolean;
  setIsOpen: (isOpen: boolean) => void;
  setIsOpenedByKeyboard: (isOpenedByKeyboard: boolean) => void;
  onPick: (kind: CommentReaction.Kind) => void;
};

function useReactionPickerTimer(): PickerTimer {
  const timerRef = useRef<number | undefined>(undefined);
  const clear = () => {
    window.clearTimeout(timerRef.current);
  };
  useEffect(function clearReactionTimerOnUnmount() {
    return () => {
      window.clearTimeout(timerRef.current);
    };
  }, []);
  const schedule = (callback: () => void, delayMs: number) => {
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(callback, delayMs);
  };
  return { clear, schedule };
}

type PickerActions = Omit<
  ReactionPickerState,
  "isOpen" | "setIsOpen" | "isOpenedByKeyboard"
>;

/** Runs `setIsOpen` after `delayMs`, replacing any pending open or close. */
function _scheduleOpen(
  options: PickerActionOptions & { nextIsOpen: boolean; delayMs: number },
): void {
  options.timer.schedule(() => {
    options.setIsOpen(options.nextIsOpen);
  }, options.delayMs);
}

function _buildPickerActions(options: PickerActionOptions): PickerActions {
  const {
    timer,
    isOpenedByKeyboard,
    setIsOpen,
    setIsOpenedByKeyboard,
    onPick,
  } = options;
  return {
    pick: (kind: CommentReaction.Kind) => {
      timer.clear();
      setIsOpen(false);
      onPick(kind);
    },
    onButtonMouseEnter: () => {
      setIsOpenedByKeyboard(false);
      _scheduleOpen({ ...options, nextIsOpen: true, delayMs: OPEN_DELAY_MS });
    },
    onButtonKeyDown: (event: KeyboardEvent) => {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        timer.clear();
        setIsOpenedByKeyboard(true);
        setIsOpen(true);
      }
    },
    onPointerEnterPicker: () => {
      timer.clear();
    },
    onPointerLeave: () => {
      // A picker opened from the keyboard stays until a pick or Escape.
      if (!isOpenedByKeyboard) {
        _scheduleOpen({
          ...options,
          nextIsOpen: false,
          delayMs: CLOSE_DELAY_MS,
        });
      }
    },
  };
}

/**
 * Open state of the reaction picker. Resting the pointer on the button
 * opens it after a delay and leaving closes it after another, unless the
 * pointer moves into the picker; the down arrow opens it at once, and then
 * the pointer leaving does not close it.
 */
export function useReactionPickerState(
  onPick: (kind: CommentReaction.Kind) => void,
): ReactionPickerState {
  const [isOpen, setIsOpen] = useState(false);
  const [isOpenedByKeyboard, setIsOpenedByKeyboard] = useState(false);
  const timer = useReactionPickerTimer();

  return {
    isOpen,
    setIsOpen,
    isOpenedByKeyboard,
    ..._buildPickerActions({
      timer,
      isOpenedByKeyboard,
      setIsOpen,
      setIsOpenedByKeyboard,
      onPick,
    }),
  };
}
