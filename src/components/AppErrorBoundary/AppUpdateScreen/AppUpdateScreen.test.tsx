// @vitest-environment happy-dom
import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppUpdateScreen } from "@/components/AppErrorBoundary/AppUpdateScreen/AppUpdateScreen";
import { render } from "@/test-utils";
import type { AppUpdateWaitStatus } from "@/lib/offline/AppUpdateWait/AppUpdateWait";

const { waitMock } = vi.hoisted(() => {
  return {
    waitMock: {
      status: "idle" as AppUpdateWaitStatus,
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
      subscribe: () => {
        return () => {};
      },
      tryAgain: waitMock.tryAgain,
    },
  };
});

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
});
