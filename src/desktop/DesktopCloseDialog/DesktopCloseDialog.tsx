import { useEffect, useId, useRef, useState } from "react";
import { DesktopCloseDialogContent } from "../DesktopCloseDialogContent";
import css from "./DesktopCloseDialog.module.css";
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

function _focusButton(button: HTMLButtonElement | undefined): void {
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
  dialog: HTMLDivElement | undefined;
  buttons: ReadonlyArray<HTMLButtonElement | undefined>;
}): void {
  const { event, dialog, buttons } = options;
  event.preventDefault();
  const focusables = buttons.filter((button): button is HTMLButtonElement => {
    return button !== undefined && !button.disabled;
  });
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
      dialog: refs.dialogRef.current ?? undefined,
      buttons: [
        refs.stayButtonRef.current ?? undefined,
        refs.confirmButtonRef.current ?? undefined,
      ],
    });
  }
}

function _onBackdropMouseDown(event: MouseEvent<HTMLDivElement>): void {
  if (event.target === event.currentTarget) {
    event.preventDefault();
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
  const [previousFocus] = useState<Element | undefined>(() => {
    return typeof document === "undefined"
      ? undefined
      : (document.activeElement ?? undefined);
  });

  useEffect(() => {
    _focusButton(stayButtonRef.current ?? undefined);
  }, [requestId]);

  useEffect(
    function restorePreviousFocusOnUnmount() {
      return () => {
        if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
          previousFocus.focus();
        }
      };
    },
    [previousFocus],
  );

  useEffect(
    function bindCloseDialogKeyDown() {
      const refs = { dialogRef, stayButtonRef, confirmButtonRef };
      const onWindowKeyDown = (event: globalThis.KeyboardEvent) => {
        _onDialogKeyDown({ event, refs, isSubmitting, onStay });
      };
      window.addEventListener("keydown", onWindowKeyDown);
      return () => {
        window.removeEventListener("keydown", onWindowKeyDown);
      };
    },
    [isSubmitting, onStay],
  );

  return { dialogRef, stayButtonRef, confirmButtonRef };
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
    <div className={css.closeDialogBackdrop} onMouseDown={_onBackdropMouseDown}>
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
