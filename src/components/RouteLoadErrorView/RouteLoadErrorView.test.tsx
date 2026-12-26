import { msg } from "@lingui/core/macro";
import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RouteLoadErrorView } from "@/components/RouteLoadErrorView/RouteLoadErrorView";
import { render } from "@/test-utils";
const { report, check } = vi.hoisted(() => ({ report: vi.fn(), check: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/lib/offline/AppUpdateWait/AppUpdateWait", () => ({ AppUpdateWait: { reportError: report, checkForUpdate: check } }));
vi.mock("@/utils/Logger", () => ({ Logger: { error: vi.fn() } }));
const title = msg`This case type failed to load`;
const message = msg`Try again in a moment`;
describe("route load errors", () => {
  afterEach(() => { report.mockClear(); check.mockClear(); vi.unstubAllEnvs(); });
  it("reports and probes ordinary errors while showing the callout", () => {
    const error = new Error("load failed");
    render(<RouteLoadErrorView error={error} title={title} message={message} />);
    expect(report).toHaveBeenCalledWith(error);
    expect(check).toHaveBeenCalledTimes(1);
    expect(screen.getByText("This case type failed to load")).toBeVisible();
  });
  it("suppresses the callout and redundant probe for the missing main table", () => {
    vi.stubEnv("DEV", false);
    const error = Object.assign(new Error("Could not find the table 'public.dashboards' in the schema cache"), { code: "PGRST205" });
    render(<RouteLoadErrorView error={error} title={title} message={message} />);
    expect(report).toHaveBeenCalledWith(error);
    expect(check).not.toHaveBeenCalled();
    expect(screen.queryByText("This case type failed to load")).toBeNull();
  });
  it("does not probe session errors", () => {
    render(<RouteLoadErrorView error={new Error("JWSError JWSInvalidSignature")} title={title} message={message} />);
    expect(check).not.toHaveBeenCalled();
  });
});
