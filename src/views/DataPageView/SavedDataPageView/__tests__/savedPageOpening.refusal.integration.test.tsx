import { act, fireEvent, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import {
  DataPageDraftClient,
  mocks,
  openSavedPage,
} from "./savedPageOpeningFixture";

it("keeps refused text readable, stops sending saves and asks before leaving", async () => {
  const { router } = await openSavedPage();
  const content = await screen.findByLabelText("Page content");
  const save = vi.mocked(DataPageDraftClient.saveDraft);
  save.mockRejectedValue({ code: "42501", hint: "data_page_not_editable" });
  vi.useFakeTimers();
  try {
    await act(async () => {
      mocks.session!.editor.commands.insertContent("Unsaved words");
      await mocks.session!.saving.saveNow();
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "You can no longer edit this dashboard",
    );
    expect(content).toHaveTextContent("Unsaved words");
    expect(content).toHaveAttribute("contenteditable", "false");
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Keep mine as a copy" }),
    ).toBeNull();
    await act(async () => {
      window.dispatchEvent(new Event("online"));
      await vi.advanceTimersByTimeAsync(65000);
    });
    expect(save).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
    act(() => {
      void router.navigate({
        to: "/$workspaceSlug/dashboards",
        params: { workspaceSlug: "acme" },
      });
    });
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Stay" }));
    expect(content).toHaveTextContent("Unsaved words");
    expect(save).toHaveBeenCalledTimes(1);
  } finally {
    vi.useRealTimers();
  }
});

it.each([{ code: "42501" }, new TypeError("Failed to fetch")])(
  "offers a retry without inventing a cause for %s",
  async (error) => {
    await openSavedPage();
    await screen.findByLabelText("Page content");
    const save = vi.mocked(DataPageDraftClient.saveDraft);
    save.mockRejectedValue(error);
    vi.useFakeTimers();
    try {
      await act(async () => {
        mocks.session!.editor.commands.insertContent("Pending words");
        await mocks.session!.saving.saveNow();
      });
      expect(screen.getByText("Not saved yet", { selector: "p" })).toBeTruthy();
      expect(screen.queryByText("Avandar did not answer")).toBeNull();
      expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2300);
      });
      expect(save).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  },
);
