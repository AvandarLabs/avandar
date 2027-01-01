/**
 * Tests for `PlatformProvider`, verifying synchronous desktop registration on a
 * loading Electrobun host and reactive switching when the desktop marker
 * arrives after first render on web.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { DesktopAuthProvider } from "$/platform/desktop/DesktopAuthProvider";
import { PlatformRegistry } from "@/config/platform/PlatformRegistry/PlatformRegistry";
import { act, render, screen } from "@/test-utils";
import { PlatformProvider, usePlatform } from "./PlatformProvider";

function PlatformKindProbe(): JSX.Element {
  const { authProvider } = usePlatform();

  return (
    <div>
      {authProvider === DesktopAuthProvider ? "desktop-auth" : "web-auth"}
    </div>
  );
}

describe("PlatformProvider", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    PlatformRegistry.resetForTests();
    delete document.documentElement.dataset.avaPlatform;
  });

  it("registers DesktopAuthProvider synchronously when Electrobun ID exists before the marker", async () => {
    vi.stubGlobal("__electrobunWebviewId", 1);

    render(
      <PlatformProvider>
        <PlatformKindProbe />
      </PlatformProvider>,
    );

    expect(screen.getByText("desktop-auth")).toBeInTheDocument();
    expect(PlatformRegistry.getImpls().authProvider).toBe(DesktopAuthProvider);

    await act(async () => {
      document.documentElement.dataset.avaPlatform = "desktop";
      await Promise.resolve();
    });

    expect(screen.getByText("desktop-auth")).toBeInTheDocument();
    expect(PlatformRegistry.getImpls().authProvider).toBe(DesktopAuthProvider);
  });

  it("switches to desktop implementations when the desktop marker arrives after first render", async () => {
    render(
      <PlatformProvider>
        <PlatformKindProbe />
      </PlatformProvider>,
    );

    expect(screen.getByText("web-auth")).toBeInTheDocument();

    await act(async () => {
      document.documentElement.dataset.avaPlatform = "desktop";
      await Promise.resolve();
    });

    expect(screen.getByText("desktop-auth")).toBeInTheDocument();
    expect(PlatformRegistry.getImpls().authProvider).toBe(DesktopAuthProvider);
  });
});
