import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GeocodeRequestError } from "$/ServerApiClient";
import { act, cleanup, fireEvent, render, screen } from "@/test-utils";
import { Logger } from "@/utils/Logger";
import { AddressSearchCooldownProvider } from "../AddressSearchCooldownProvider";

const mocks = vi.hoisted(() => {
  return { post: vi.fn() };
});
vi.mock("@/clients/APIClient", () => {
  return { APIClient: { post: mocks.post } };
});

const { AddressSearchField } = await import("../AddressSearchField");

const PRIVATE_SENTINEL = "synthetic-private-diagnostic-address";
const CANDIDATE = {
  label: `${PRIVATE_SENTINEL}-result`,
  latitude: 12.345678,
  longitude: -87.654321,
  confidence: 0.75,
};

function _field(scopeKey: string) {
  return (
    <AddressSearchCooldownProvider key={scopeKey} scopeKey={scopeKey}>
      <AddressSearchField
        getBiasBox={() => {
          return {
            west: -88.765432,
            south: 11.234567,
            east: -86.765432,
            north: 13.234567,
          };
        }}
        previewAddress={() => {
          return { inView: false, show: vi.fn(), clear: vi.fn() };
        }}
        onPick={vi.fn()}
      />
    </AddressSearchCooldownProvider>
  );
}

function _submit(text: string): void {
  const input = screen.getByRole("textbox", { name: "Search an address" });
  fireEvent.change(input, { target: { value: text } });
  fireEvent.keyDown(input, { key: "Enter" });
}

async function _advance(milliseconds: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(milliseconds);
  });
}

describe("address field diagnostic totals", () => {
  beforeEach(() => {
    mocks.post.mockReset();
    mocks.post.mockResolvedValue({ candidates: [CANDIDATE] });
    vi.spyOn(Logger, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("counts accepted actions once, excluding blocked searches and map previews", async () => {
    vi.useFakeTimers();
    mocks.post.mockRejectedValueOnce(new GeocodeRequestError(429, 5));
    const { unmount } = render(_field(`${PRIVATE_SENTINEL}-scope-1`));
    _submit("ab");
    _submit(PRIVATE_SENTINEL);
    fireEvent.keyDown(
      screen.getByRole("textbox", { name: "Search an address" }),
      { key: "Enter" },
    );
    await _advance(0);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    fireEvent.keyDown(
      screen.getByRole("textbox", { name: "Search an address" }),
      { key: "Enter" },
    );
    expect(mocks.post).toHaveBeenCalledTimes(1);
    await _advance(5000);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await _advance(0);
    expect(mocks.post).toHaveBeenCalledTimes(2);
    const candidate = screen.getByRole("button", { name: CANDIDATE.label });
    fireEvent.focus(candidate);
    fireEvent.pointerEnter(screen.getByRole("listitem"));
    fireEvent.click(
      screen.getByRole("button", { name: "Show on map, match 1" }),
    );
    fireEvent.click(candidate);
    expect(Logger.log).not.toHaveBeenCalled();
    unmount();
    expect(vi.mocked(Logger.log).mock.calls).toEqual([
      ["Address search actions", { submit: 1, retry: 1, pick: 1 }],
    ]);
  });

  it("reports independent totals when a field is replaced for a different scope", async () => {
    const { rerender, unmount } = render(_field(`${PRIVATE_SENTINEL}-scope-2`));
    _submit(PRIVATE_SENTINEL);
    await screen.findByRole("button", { name: CANDIDATE.label });
    rerender(_field(`${PRIVATE_SENTINEL}-scope-3`));
    expect(screen.queryByRole("button", { name: CANDIDATE.label })).toBeNull();
    _submit(PRIVATE_SENTINEL);
    const candidate = await screen.findByRole("button", {
      name: CANDIDATE.label,
    });
    fireEvent.click(candidate);
    unmount();
    expect(vi.mocked(Logger.log).mock.calls).toEqual([
      ["Address search actions", { submit: 1, retry: 0, pick: 0 }],
      ["Address search actions", { submit: 1, retry: 0, pick: 1 }],
    ]);
  });

  it("still cancels a pending request if cleanup logging fails", () => {
    mocks.post.mockReturnValue(new Promise(() => {}));
    vi.mocked(Logger.log).mockImplementation(() => {
      throw new Error(PRIVATE_SENTINEL);
    });
    const { unmount } = render(_field(`${PRIVATE_SENTINEL}-scope-4`));
    _submit(PRIVATE_SENTINEL);
    const signal = mocks.post.mock.calls[0]![0].signal as AbortSignal;
    expect(() => {
      unmount();
    }).not.toThrow();
    expect(signal.aborted).toBe(true);
    expect(Logger.log).toHaveBeenCalledTimes(1);
  });
});
