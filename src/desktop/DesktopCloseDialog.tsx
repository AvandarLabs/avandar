import { useEffect, useId, useRef, useState } from "react";
import { DesktopCloseDialogContent } from "./DesktopCloseDialogContent";
import css from "./DesktopStart.module.css";
import type { HostClosePayload } from "$/platform/ipc/contracts/HostContracts";
import type { MouseEvent, ReactNode, RefObject } from "react";

type Props = {
  request: HostClosePayload;
  isSubmitting: boolean;
  hasReplyError?: boolean;
  onStay: () => void;
  onConfirm: () => void;
};

type CloseDialogRefs = {
  dialogRef: RefObject<HTMLDivElement | null>;
  stayButtonRef: RefObject<HTMLButtonElement | null>;
  confirmButtonRef: RefObject<HTMLButtonElement | null>;
};

function _restorePreviousFocus(previous: Element | null): void {
  if (previous instanceof HTMLElement && previous.isConnected) {
    previous.focus();
  }
}

function _getEnabledButtons(
  buttons: ReadonlyArray<HTMLButtonElement | null>,
): HTMLButtonElement[] {
  return buttons.filter((button): button is HTMLButtonElement => {
    return button !== null && !button.disabled;
  });
}

function _focusButton(button: HTMLButtonElement | null | undefined): void {
  if (!button) {
    return;
  }
  button.focus();
  if (typeof button.scrollIntoView === "function") {
    button.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
}

function _trapDialogTabKey(options: {
  event: globalThis.KeyboardEvent;
  dialog: HTMLDivElement | null;
  buttons: ReadonlyArray<HTMLButtonElement | null>;
}): void {
  const { event, dialog, buttons } = options;
  event.preventDefault();
  const focusables = _getEnabledButtons(buttons);
  if (focusables.length === 0) {
    dialog?.focus();
    return;
  }
  const active = document.activeElement;
  const currentIndex =
    active instanceof HTMLButtonElement ? focusables.indexOf(active) : -1;
  if (currentIndex === -1) {
    const target = event.shiftKey
      ? focusables[focusables.length - 1]
      : focusables[0];
    _focusButton(target);
    return;
  }
  const count = focusables.length;
  const step = event.shiftKey ? -1 : 1;
  const nextIndex = (currentIndex + step + count) % count;
  _focusButton(focusables[nextIndex]);
}

function _getCurrentActiveElement(): Element | null {
  return typeof document === "undefined" ? null : document.activeElement;
}

function _onDialogKeyDown(options: {
  event: globalThis.KeyboardEvent;
  refs: CloseDialogRefs;
  isSubmitting: boolean;
  onStay: () => void;
}): void {
  const { event, refs, isSubmitting, onStay } = options;
  if (event.key === "Escape") {
    if (!isSubmitting) {
      event.preventDefault();
      onStay();
    }
    return;
  }
  if (event.key === "Tab") {
    _trapDialogTabKey({
      event,
      dialog: refs.dialogRef.current,
      buttons: [refs.stayButtonRef.current, refs.confirmButtonRef.current],
    });
  }
}

function useCloseDialogFocus({
  requestId,
  isSubmitting,
  onStay,
}: {
  requestId: number;
  isSubmitting: boolean;
  onStay: () => void;
}): CloseDialogRefs {
  const dialogRef = useRef<HTMLDivElement>(null);
  const stayButtonRef = useRef<HTMLButtonElement>(null);
  const confirmButtonRef = useRef<HTMLButtonElement>(null);
  const [previousFocus] = useState<Element | null>(_getCurrentActiveElement);

  useEffect(() => {
    _focusButton(stayButtonRef.current);
  }, [requestId]);

  useEffect(() => {
    return () => {
      _restorePreviousFocus(previousFocus);
    };
  }, [previousFocus]);

  useEffect(() => {
    const refs = { dialogRef, stayButtonRef, confirmButtonRef };
    const onWindowKeyDown = (event: globalThis.KeyboardEvent) => {
      _onDialogKeyDown({ event, refs, isSubmitting, onStay });
    };
    window.addEventListener("keydown", onWindowKeyDown);
    return () => {
      window.removeEventListener("keydown", onWindowKeyDown);
    };
  }, [isSubmitting, onStay]);

  return { dialogRef, stayButtonRef, confirmButtonRef };
}

function _onBackdropMouseDown(event: MouseEvent<HTMLDivElement>): void {
  if (event.target === event.currentTarget) {
    event.preventDefault();
  }
}

/**
 * Accessible CSS-Module alertdialog asking the user to Stay or confirm closing
 * when the desktop host reports an active close, quit, restart, or update
 * confirmation request.
 *
 * Rendered as a sibling of `<main>` via `DesktopShellLayout` without Mantine
 * `Modal` so no un-nonced runtime style tags are injected under strict CSP.
 */
export function DesktopCloseDialog({
  request,
  isSubmitting,
  hasReplyError = false,
  onStay,
  onConfirm,
}: Props): ReactNode {
  const titleId = useId();
  const descriptionId = useId();
  const { dialogRef, stayButtonRef, confirmButtonRef } = useCloseDialogFocus({
    requestId: request.id,
    isSubmitting,
    onStay,
  });

  return (
    <div className={css.closeBackdrop} onMouseDown={_onBackdropMouseDown}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className={css.closeDialog}
      >
        <DesktopCloseDialogContent
          reason={request.reason}
          titleId={titleId}
          descriptionId={descriptionId}
          stayButtonRef={stayButtonRef}
          confirmButtonRef={confirmButtonRef}
          isSubmitting={isSubmitting}
          hasReplyError={hasReplyError}
          onStay={onStay}
          onConfirm={onConfirm}
        />
      </div>
    </div>
  );
}
