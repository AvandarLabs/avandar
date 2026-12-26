// @vitest-environment happy-dom
import { useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@/test-utils";
import { useChatPanelComposerAutoFocus } from "./useChatPanelComposerAutoFocus";

function _createAsideWithTransition(): HTMLElement {
  const aside = document.createElement("aside");
  aside.style.transition = "transform 200ms ease";
  document.body.append(aside);
  return aside;
}

function _dispatchAsideTransformTransitionEnd(aside: HTMLElement): void {
  const event = new Event("transitionend", { bubbles: true });
  Object.defineProperty(event, "propertyName", { value: "transform" });
  aside.dispatchEvent(event);
}

describe("useChatPanelComposerAutoFocus", () => {
  afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  it("does not focus on initial mount when the panel is already open", () => {
    const focus = vi.fn();
    const panel = document.createElement("div");
    const input = document.createElement("textarea");
    input.focus = focus;
    panel.append(input);
    document.body.append(panel);

    renderHook(() => {
      const panelRef = useRef(panel);
      const composerInputRef = useRef(input);
      useChatPanelComposerAutoFocus({
        isOpen: true,
        panelRef,
        composerInputRef,
      });
    });

    expect(focus).not.toHaveBeenCalled();
  });

  it("focuses the composer after the AppShell aside transform transition ends", () => {
    const focus = vi.fn();
    const aside = _createAsideWithTransition();
    const panel = document.createElement("div");
    const input = document.createElement("textarea");
    input.focus = focus;
    aside.append(panel);
    panel.append(input);

    const { rerender } = renderHook(
      ({ isOpen }: { isOpen: boolean }) => {
        const panelRef = useRef(panel);
        const composerInputRef = useRef(input);
        useChatPanelComposerAutoFocus({
          isOpen,
          panelRef,
          composerInputRef,
        });
      },
      { initialProps: { isOpen: false } },
    );

    rerender({ isOpen: true });

    act(() => {
      _dispatchAsideTransformTransitionEnd(aside);
    });

    expect(focus).toHaveBeenCalledTimes(1);
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it("skips focus when the user is typing in an input outside the panel", () => {
    const focus = vi.fn();
    const aside = _createAsideWithTransition();
    const panel = document.createElement("div");
    const input = document.createElement("textarea");
    input.focus = focus;
    const externalInput = document.createElement("input");
    aside.append(panel);
    panel.append(input);
    document.body.append(externalInput);
    externalInput.focus();

    const { rerender } = renderHook(
      ({ isOpen }: { isOpen: boolean }) => {
        const panelRef = useRef(panel);
        const composerInputRef = useRef(input);
        useChatPanelComposerAutoFocus({
          isOpen,
          panelRef,
          composerInputRef,
        });
      },
      { initialProps: { isOpen: false } },
    );

    rerender({ isOpen: true });

    act(() => {
      _dispatchAsideTransformTransitionEnd(aside);
    });

    expect(focus).not.toHaveBeenCalled();
  });
  it.each([
    ["an editable", "true", 1],
    ["a read-only", "false", 0],
  ] as const)(
    "focuses %s rich text composer only when it takes input",
    (_label, contentEditable, expectedFocusCount) => {
      const focus = vi.fn();
      const aside = _createAsideWithTransition();
      const panel = document.createElement("div");
      const editingArea = document.createElement("div");
      editingArea.setAttribute("contenteditable", contentEditable);
      editingArea.focus = focus;
      aside.append(panel);
      panel.append(editingArea);

      const { rerender } = renderHook(
        ({ isOpen }: { isOpen: boolean }) => {
          const panelRef = useRef(panel);
          const composerInputRef = useRef<HTMLElement>(editingArea);
          useChatPanelComposerAutoFocus({
            isOpen,
            panelRef,
            composerInputRef,
          });
        },
        { initialProps: { isOpen: false } },
      );

      rerender({ isOpen: true });

      act(() => {
        _dispatchAsideTransformTransitionEnd(aside);
      });

      expect(focus).toHaveBeenCalledTimes(expectedFocusCount);
    },
  );
});
