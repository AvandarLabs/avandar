import { noop } from "@avandar/utils";
import { Modal } from "@mantine/core";
// @vitest-environment happy-dom
import { useHotkeys } from "@mantine/hooks";
import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppUpdateScreen } from "@/components/AppErrorBoundary/AppUpdateScreen/AppUpdateScreen";
import { render } from "@/test-utils";
import type { AppUpdateWaitStatus } from "@/lib/offline/AppUpdateWait/AppUpdateWait";

const { waitMock } = vi.hoisted(() => {
  return {
    waitMock: {
      status: "idle" as AppUpdateWaitStatus,
      listeners: new Set<() => void>(),
      setStatus(nextStatus: AppUpdateWaitStatus) {
        this.status = nextStatus;
        this.listeners.forEach((listener) => {
          listener();
        });
      },
      resume: vi.fn(),
      tryAgain: vi.fn(),
    },
  };
});
vi.mock("@/lib/offline/AppUpdateWait/AppUpdateWait", () => {
  return {
    AppUpdateWait: {
      getStatus: () => {
        return waitMock.status;
      },
      resume: waitMock.resume,
      subscribe: (listener: () => void) => {
        waitMock.listeners.add(listener);
        return () => {
          waitMock.listeners.delete(listener);
        };
      },
      tryAgain: waitMock.tryAgain,
    },
  };
});

function BackgroundHotkeys({ onSave }: Readonly<{ onSave: () => void }>) {
  useHotkeys([["mod+S", onSave]]);
  return <button>Background action</button>;
}

describe("AppUpdateScreen", () => {
  afterEach(() => {
    waitMock.status = "idle";
    waitMock.resume.mockReset();
    waitMock.tryAgain.mockReset();
  });
  it("resumes an earlier wait on mount and shows nothing when idle", () => {
    render(<AppUpdateScreen />);
    expect(waitMock.resume).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("explains automatic reload without offering an action while waiting", () => {
    waitMock.status = "waiting";
    render(<AppUpdateScreen />);
    expect(
      screen.getByRole("dialog", { name: "Avandar is being updated" }),
    ).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent(
      "The page will reload by itself when it's ready.",
    );
    expect(screen.queryByRole("button")).toBeNull();
  });
  it.each(["held", "stopped"] as const)(
    "offers retry with the longer wait message when %s",
    (status) => {
      waitMock.status = status;
      render(<AppUpdateScreen />);
      expect(screen.getByRole("status")).toHaveTextContent(
        "This is taking longer than usual. You can try again now, or come back later.",
      );
      fireEvent.click(screen.getByRole("button", { name: "Try again" }));
      expect(waitMock.tryAgain).toHaveBeenCalledTimes(1);
    },
  );
  it("retains focus after retry and blocks background hotkeys", () => {
    waitMock.status = "held";
    waitMock.tryAgain.mockImplementation(() => {
      waitMock.setStatus("waiting");
    });
    const hotkey = vi.fn();
    document.documentElement.addEventListener("keydown", hotkey);
    render(
      <>
        <button>Background action</button>
        <AppUpdateScreen />
      </>,
    );
    const button = screen.getByRole("button", { name: "Try again" });
    button.focus();
    fireEvent.keyDown(button, { key: "s", ctrlKey: true });
    expect(hotkey).not.toHaveBeenCalled();
    fireEvent.click(button);
    const dialog = screen.getByRole("dialog");
    expect(document.activeElement).toBe(dialog);
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(dialog).toBeVisible();
    act(() => {
      waitMock.setStatus("held");
    });
    document.documentElement.removeEventListener("keydown", hotkey);
  });
  it("makes background portal and content inert and restores them", () => {
    waitMock.status = "waiting";
    const { container } = render(
      <>
        <button>Background</button>
        <Modal opened onClose={() => {}} title="Other modal">
          <button>Other</button>
        </Modal>
        <AppUpdateScreen />
      </>,
    );
    const other = Array.from(document.body.children).find((child) => {
      return child.textContent?.includes("Other modal");
    }) as HTMLElement;
    expect(container.inert).toBe(true);
    expect(other.inert).toBe(true);
    act(() => {
      waitMock.setStatus("idle");
    });
    expect(container.inert).toBe(false);
    expect(other.inert).toBe(false);
  });

  it("keeps tab navigation within the dialog across retry transitions", () => {
    waitMock.status = "held";
    waitMock.tryAgain.mockImplementation(() => {
      waitMock.setStatus("waiting");
    });
    render(
      <>
        <button>Background action</button>
        <AppUpdateScreen />
      </>,
    );
    const button = screen.getByRole("button", { name: "Try again" });
    button.focus();
    const enter = new KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
    });
    const space = new KeyboardEvent("keydown", {
      key: " ",
      bubbles: true,
      cancelable: true,
    });
    button.dispatchEvent(enter);
    button.dispatchEvent(space);
    expect(enter.defaultPrevented).toBe(false);
    expect(space.defaultPrevented).toBe(false);
    fireEvent.click(button);
    const dialog = screen.getByRole("dialog");
    expect(document.activeElement).toBe(dialog);
    fireEvent.keyDown(dialog, { key: "Tab", code: "Tab" });
    expect(document.activeElement).toBe(dialog);
    fireEvent.keyDown(dialog, { key: "Tab", code: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(dialog);
    act(() => {
      waitMock.setStatus("held");
    });
    const retry = screen.getByRole("button", { name: "Try again" });
    fireEvent.keyDown(dialog, { key: "Tab", code: "Tab" });
    expect(document.activeElement).toBe(retry);
  });

  it("allows the background hotkey while the update screen is idle", () => {
    const onSave = vi.fn();
    render(
      <>
        <BackgroundHotkeys onSave={onSave} />
        <AppUpdateScreen />
      </>,
    );
    const button = screen.getByRole("button", { name: "Background action" });
    fireEvent.keyDown(button, { key: "s", ctrlKey: true });
    fireEvent.keyDown(button, { key: "s", metaKey: true });
    expect(onSave).toHaveBeenCalled();
  });
  it("suppresses real Mantine hotkeys from the retry button and dialog", () => {
    waitMock.status = "held";
    waitMock.tryAgain.mockImplementation(() => {
      waitMock.setStatus("waiting");
    });
    const onSave = vi.fn();
    render(
      <>
        <BackgroundHotkeys onSave={onSave} />
        <AppUpdateScreen />
      </>,
    );
    const button = screen.getByRole("button", { name: "Try again" });
    button.focus();
    fireEvent.keyDown(button, { key: "s", ctrlKey: true });
    fireEvent.keyDown(button, { key: "s", metaKey: true });
    fireEvent.click(button);
    const dialog = screen.getByRole("dialog");
    fireEvent.keyDown(dialog, { key: "s", ctrlKey: true });
    fireEvent.keyDown(dialog, { key: "s", metaKey: true });
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(onSave).not.toHaveBeenCalled();
    expect(dialog).toBeVisible();
  });
  it("marks a Mantine modal mounted after AppUpdateScreen inert and keeps focus and Enter out of its autofocus button", async () => {
    waitMock.status = "held";
    waitMock.tryAgain.mockImplementation(() => {
      waitMock.setStatus("waiting");
    });
    const onLaterAction = vi.fn();

    const { rerender } = render(<AppUpdateScreen />);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    const updateDialog = screen.getByRole("dialog", {
      name: "Avandar is being updated",
    });
    expect(updateDialog.contains(document.activeElement)).toBe(true);

    const childrenBefore = new Set(Array.from(document.body.children));
    rerender(
      <>
        <AppUpdateScreen />
        <Modal
          opened
          onClose={noop}
          title="Late modal"
          trapFocus={false}
          portalProps={{ reuseTargetNode: false }}
          transitionProps={{ duration: 0 }}
        >
          <button data-autofocus onClick={onLaterAction}>
            Late action
          </button>
        </Modal>
      </>,
    );
    await act(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });
    });

    const latePortal = Array.from(document.body.children).find((child) => {
      return child.textContent?.includes("Late modal");
    }) as HTMLElement;
    expect(childrenBefore.has(latePortal)).toBe(false);
    expect(latePortal.inert).toBe(true);
    expect(updateDialog.contains(document.activeElement)).toBe(true);

    // Even a synchronous focus attempt on the late button must redirect back.
    const lateButton = latePortal.querySelector("button")!;
    lateButton.focus();
    expect(updateDialog.contains(document.activeElement)).toBe(true);

    fireEvent.keyDown(document.activeElement!, { key: "Tab", code: "Tab" });
    fireEvent.keyDown(document.activeElement!, {
      key: "Tab",
      code: "Tab",
      shiftKey: true,
    });
    expect(updateDialog.contains(document.activeElement)).toBe(true);

    fireEvent.keyDown(document.activeElement!, { key: "Enter", code: "Enter" });
    expect(onLaterAction).not.toHaveBeenCalled();

    act(() => {
      waitMock.setStatus("idle");
    });
    expect(latePortal.inert).toBe(false);
  });

  it("returns focus from a sibling focused in the task that adds it", () => {
    waitMock.status = "held";
    render(<AppUpdateScreen />);
    const late = document.createElement("button");
    document.body.append(late);
    try {
      late.focus();
      expect(document.activeElement).toBe(
        screen.getByRole("dialog", { name: "Avandar is being updated" }),
      );
      expect(late.inert).toBe(true);
    } finally {
      late.remove();
    }
  });

  it("preserves elements that were already inert before AppUpdateScreen opened", () => {
    const preInert = document.createElement("div");
    preInert.inert = true;
    document.body.appendChild(preInert);
    try {
      waitMock.status = "waiting";
      render(<AppUpdateScreen />);
      expect(preInert.inert).toBe(true);

      act(() => {
        waitMock.setStatus("idle");
      });
      expect(preInert.inert).toBe(true);
    } finally {
      preInert.remove();
    }
  });
  it("isolates a body sibling added while the update dialog is open", async () => {
    waitMock.status = "waiting";
    render(<AppUpdateScreen />);
    const late = document.createElement("div");
    document.body.appendChild(late);
    try {
      await act(async () => {
        await Promise.resolve();
      });
      expect(late.inert).toBe(true);
    } finally {
      late.remove();
    }
  });
  it("does not close an underlying Mantine Modal when Escape is pressed on the update dialog", () => {
    waitMock.status = "waiting";
    const onCloseBackground = vi.fn();
    render(
      <>
        <Modal
          opened
          onClose={onCloseBackground}
          title="Background modal"
          transitionProps={{ duration: 0 }}
        >
          <button>Inside background modal</button>
        </Modal>
        <AppUpdateScreen />
      </>,
    );

    const updateDialog = screen.getByRole("dialog", {
      name: "Avandar is being updated",
    });
    fireEvent.keyDown(updateDialog, { key: "Escape", code: "Escape" });

    expect(onCloseBackground).not.toHaveBeenCalled();
    expect(updateDialog).toBeVisible();
  });
});
