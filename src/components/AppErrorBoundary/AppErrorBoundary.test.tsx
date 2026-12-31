// @vitest-environment happy-dom
import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppErrorBoundary } from "@/components/AppErrorBoundary/AppErrorBoundary";
import { render } from "@/test-utils";

const { checkForUpdateMock, reportErrorMock } = vi.hoisted(() => {
  return {
    checkForUpdateMock: vi.fn(),
    reportErrorMock: vi.fn(),
  };
});
vi.mock("@/lib/offline/AppUpdateWait/AppUpdateWait", () => {
  return {
    AppUpdateWait: {
      checkForUpdate: checkForUpdateMock,
      reportError: reportErrorMock,
    },
  };
});
const missingError = Object.assign(
  new Error("Could not find the table 'public.dashboards' in the schema cache"),
  { code: "PGRST205" },
);
describe("AppErrorBoundary", () => {
  beforeEach(() => {
    return vi.stubEnv("DEV", false);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    checkForUpdateMock.mockReset();
    reportErrorMock.mockReset();
  });
  it("leaves update errors to the update screen", () => {
    render(<AppErrorBoundary error={missingError} reset={vi.fn()} />);
    expect(reportErrorMock).toHaveBeenCalledWith(missingError);
    expect(checkForUpdateMock).not.toHaveBeenCalled();
    expect(screen.queryByText("Something went wrong")).toBeNull();
  });
  it("checks for an update after another error", () => {
    render(
      <AppErrorBoundary error={new Error("Invalid input")} reset={vi.fn()} />,
    );
    expect(checkForUpdateMock).toHaveBeenCalledTimes(1);
  });
  it("shows the usual error screen for a network failure", () => {
    render(
      <AppErrorBoundary
        error={new TypeError("Failed to fetch")}
        reset={vi.fn()}
      />,
    );
    expect(screen.getByText("Something went wrong")).toBeVisible();
  });
});
