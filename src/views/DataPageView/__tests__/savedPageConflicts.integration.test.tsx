import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { getDataPageAttribute } from "@/views/DataPageView/editor/dataPageAttributes";
import { replaceDataPage } from "@/views/DataPageView/editor/replaceDataPage/replaceDataPage";
import {
  CopyNeedsWebError,
  DataPageDocument,
  DataPageDraftClient,
  AddLine,
  openConflictEditor,
  triggerEditorConflict,
  conflictFixtureState,
} from "./savedPageConflictFixture";
import type { DataPageIdentity } from "@/views/DataPageView/DataPageView";

it("copies the held type after reloading the conflicting version", async () => {
  const { onOpenCopy } = await openConflictEditor();
  const { editor } = conflictFixtureState.session!;
  expect(getDataPageAttribute(editor.state, "pageType")).toBe("dashboard");
  const template = {
    ...DataPageDocument.makeEmpty(),
    header: { title: "Quarterly cases" },
  };
  act(() => {
    replaceDataPage(editor, template, { pageType: "article" });
  });
  await act(async () => {
    await conflictFixtureState.session!.saving.saveNow();
  });
  fireEvent.click(
    await screen.findByRole("button", { name: "Show their version" }),
  );
  await screen.findByText("This is the newer version. Yours is still here.");
  expect(
    getDataPageAttribute(
      conflictFixtureState.session!.editor.state,
      "pageType",
    ),
  ).toBe("dashboard");

  vi.mocked(DataPageDraftClient.createPageCopy).mockResolvedValueOnce(
    "copy" as DataPageIdentity["dataPageId"],
  );
  fireEvent.click(screen.getByRole("button", { name: "Keep mine as a copy" }));
  await waitFor(() => {
    expect(onOpenCopy).toHaveBeenCalledWith({
      dataPageId: "copy",
      missingPictureCount: 0,
    });
  });
  expect(DataPageDraftClient.createPageCopy).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      pageType: "article",
      name: "Quarterly cases (copy)",
    }),
  );
});

it("focuses the conflict band, freezes every editor control, and clears its sticky offset on reload", async () => {
  await openConflictEditor();
  await triggerEditorConflict();
  const band = screen.getByRole("alert");
  expect(band).toBe(document.activeElement);
  expect(conflictFixtureState.session!.isReadOnly).toBe(true);
  expect(conflictFixtureState.session!.editor.isEditable).toBe(false);
  expect(screen.queryByRole("textbox", { name: "Page title" })).toBeNull();
  expect(screen.getByRole("heading", { name: "Meals" })).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Undo" }).hasAttribute("disabled"),
  ).toBe(true);
  expect(
    screen
      .getByTestId("scroll-area")
      .style.getPropertyValue("--data-page-sticky-offset"),
  ).not.toBe("");
  expect(
    within(band).getByRole("button", { name: "Keep mine as a copy" }),
  ).toBeTruthy();
  fireEvent.click(
    within(band).getByRole("button", { name: "Show their version" }),
  );
  await screen.findByText("This is the newer version. Yours is still here.");
  expect(
    screen
      .getByTestId("scroll-area")
      .style.getPropertyValue("--data-page-sticky-offset"),
  ).toBe("");
  expect(conflictFixtureState.session!.editor.can().undo()).toBe(false);
  expect(conflictFixtureState.session!.isReadOnly).toBe(false);
});

it("keeps the displayed and held document intact when the conflict band gets history shortcuts", async () => {
  const { onOpenCopy } = await openConflictEditor();
  const { editor } = conflictFixtureState.session!;
  const title = screen.getByRole("textbox", { name: "Page title" });
  act(() => {
    editor.commands.insertContent("My sentence");
  });
  fireEvent.change(title, { target: { value: "Another title" } });
  act(() => {
    editor.commands.undo();
  });
  expect(editor.can().undo()).toBe(true);
  expect(editor.can().redo()).toBe(true);
  await act(async () => {
    await conflictFixtureState.session!.saving.saveNow();
  });
  await screen.findByText("Someone else changed this page");
  const band = screen.getByRole("alert");
  expect(document.activeElement).toBe(band);
  const expected = editor.getJSON();
  const held = structuredClone(
    conflictFixtureState.session!.heldVersions.versions[0]!.document,
  );
  expect(held.header.title).toBe("Meals");
  expect(JSON.stringify(held)).toContain("My sentence");
  fireEvent.keyDown(band, { ctrlKey: true, key: "z" });
  expect(editor.getJSON()).toEqual(expected);
  fireEvent.keyDown(band, { metaKey: true, shiftKey: true, key: "Z" });
  expect(editor.getJSON()).toEqual(expected);
  expect(
    conflictFixtureState.session!.heldVersions.versions[0]!.document,
  ).toEqual(held);
  vi.mocked(DataPageDraftClient.createPageCopy).mockResolvedValueOnce(
    "copy" as DataPageIdentity["dataPageId"],
  );
  fireEvent.click(screen.getByRole("button", { name: "Keep mine as a copy" }));
  await waitFor(() => {
    return expect(onOpenCopy).toHaveBeenCalledWith({
      dataPageId: "copy",
      missingPictureCount: 0,
    });
  });
  expect(
    vi.mocked(DataPageDraftClient.createPageCopy).mock.calls[0]?.[0].document,
  ).toEqual({
    ...held,
    header: { ...held.header, title: "Meals (copy)" },
  });
});

it("keeps two conflict snapshots independently and copies the cleaned author document", async () => {
  const { onOpenCopy } = await openConflictEditor();
  act(() => {
    conflictFixtureState.session!.editor.commands.insertContent(
      "First sentence",
    );
    AddLine.open(conflictFixtureState.session!.editor.view, 0);
  });
  await act(async () => {
    await conflictFixtureState.session!.saving.saveNow();
  });
  fireEvent.click(
    await screen.findByRole("button", { name: "Show their version" }),
  );
  await screen.findByText("This is the newer version. Yours is still here.");
  await triggerEditorConflict("Second sentence");
  expect(
    screen.getAllByRole("button", { name: "Keep mine as a copy" }),
  ).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: "Show their version" }));
  await waitFor(() => {
    return expect(screen.getAllByText(/Your version from/)).toHaveLength(2);
  });
  vi.mocked(DataPageDraftClient.createPageCopy).mockResolvedValueOnce(
    "copy" as DataPageIdentity["dataPageId"],
  );
  fireEvent.click(
    screen.getAllByRole("button", { name: "Keep mine as a copy" })[1]!,
  );
  await waitFor(() => {
    return expect(onOpenCopy).toHaveBeenCalledWith({
      dataPageId: "copy",
      missingPictureCount: 0,
    });
  });
  const copy = vi.mocked(DataPageDraftClient.createPageCopy).mock.calls[0]![0];
  expect(copy.name).toBe("Meals (copy)");
  expect(copy.document?.header.title).toBe("Meals (copy)");
  expect(JSON.stringify(copy.document)).toContain("First sentence");
  expect(JSON.stringify(copy.document)).not.toContain('"/"');
  expect(
    screen.getAllByRole("button", { name: "Keep mine as a copy" }),
  ).toHaveLength(1);
});

it("keeps a failed copy in the band with a recoverable reason", async () => {
  await openConflictEditor();
  await triggerEditorConflict();
  vi.mocked(DataPageDraftClient.createPageCopy).mockRejectedValueOnce({
    code: "42501",
  });
  fireEvent.click(screen.getByRole("button", { name: "Keep mine as a copy" }));
  await screen.findByText(/Ask your workspace admin for access/);
  expect(
    screen.getByRole("button", { name: "Show their version" }),
  ).toBeTruthy();
  expect(conflictFixtureState.session!.heldVersions.versions).toHaveLength(1);
});

it("keeps a desktop-only version here without directing the author to another browser", async () => {
  await openConflictEditor();
  await triggerEditorConflict();
  vi.mocked(DataPageDraftClient.createPageCopy).mockRejectedValueOnce(
    new CopyNeedsWebError(),
  );
  fireEvent.click(screen.getByRole("button", { name: "Keep mine as a copy" }));
  const error = await screen.findByText(/Your changes are still here/);
  expect(error.textContent).not.toMatch(/browser|again/i);
  expect(error.textContent).toMatch(/desktop app/i);
  expect(error.textContent).toMatch(/keep this page open/i);
  expect(conflictFixtureState.session!.heldVersions.versions).toHaveLength(1);
});

it("offers only supported desktop conflict choices and protects the version until explicit deletion", async () => {
  document.documentElement.dataset.avaPlatform = "desktop";
  try {
    const { router } = await openConflictEditor({ browser: true });
    await triggerEditorConflict("Local text");
    const band = screen.getByRole("alert");
    expect(
      within(band).queryByRole("button", { name: "Keep mine as a copy" }),
    ).toBeNull();
    expect(band.textContent).toContain("Your last changes are not saved.");
    expect(band.textContent).toMatch(/copy any text you need/i);
    act(() => {
      void router.navigate({ href: "/next" });
    });
    const leave = await screen.findByRole("dialog");
    expect(
      within(leave).queryByRole("button", { name: "Keep mine as a copy" }),
    ).toBeNull();
    expect(
      within(leave).getByRole("button", { name: "Delete my version" }),
    ).toBeTruthy();
    fireEvent.click(within(leave).getByRole("button", { name: "Stay" }));
    await waitFor(() => {
      return expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(screen.queryByText("Destination")).toBeNull();
    expect(conflictFixtureState.session!.editor.getText()).toContain(
      "Local text",
    );
    fireEvent.click(
      within(band).getByRole("button", { name: "Show their version" }),
    );
    const close = await screen.findByRole("button", {
      name: "Close my version",
    });
    expect(
      screen.queryByRole("button", { name: "Keep mine as a copy" }),
    ).toBeNull();
    expect(
      JSON.stringify(
        conflictFixtureState.session!.heldVersions.versions[0]?.document,
      ),
    ).toContain("Local text");
    const heldEvent = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(heldEvent);
    expect(heldEvent.defaultPrevented).toBe(true);
    fireEvent.click(close);
    const row = await screen.findByRole("dialog");
    expect(
      within(row).queryByRole("button", { name: "Keep mine as a copy" }),
    ).toBeNull();
    await waitFor(() => {
      return expect(document.activeElement).toBe(
        within(row).getByRole("button", { name: "Stay" }),
      );
    });
    fireEvent.click(
      within(row).getByRole("button", { name: "Delete my version" }),
    );
    await waitFor(() => {
      return expect(
        screen.queryByRole("button", { name: "Close my version" }),
      ).toBeNull();
    });
    expect(conflictFixtureState.session!.heldVersions.versions).toHaveLength(0);
    expect(DataPageDraftClient.createPageCopy).not.toHaveBeenCalled();
  } finally {
    delete document.documentElement.dataset.avaPlatform;
  }
});

it("asks before closing a held line and Escape keeps it", async () => {
  await openConflictEditor();
  await triggerEditorConflict();
  fireEvent.click(screen.getByRole("button", { name: "Show their version" }));
  const close = await screen.findByRole("button", { name: "Close my version" });
  close.focus();
  fireEvent.click(close);
  const dialog = await screen.findByRole("dialog");
  await waitFor(() => {
    return expect(
      within(dialog).getByRole("button", { name: "Keep mine as a copy" }),
    ).toBe(document.activeElement);
  });
  fireEvent.keyDown(document.activeElement!, { key: "Escape", code: "Escape" });
  await waitFor(() => {
    return expect(screen.queryByRole("dialog")).toBeNull();
  });
  await waitFor(() => {
    return expect(document.activeElement).toBe(close);
  });
  fireEvent.click(screen.getByRole("button", { name: "Close my version" }));
  fireEvent.click(
    within(await screen.findByRole("dialog")).getByRole("button", {
      name: "Delete my version",
    }),
  );
  await waitFor(() => {
    return expect(
      screen.queryByRole("button", { name: "Close my version" }),
    ).toBeNull();
  });
});

it("copies every held version before completing navigation", async () => {
  const { router, onCopiesSaved } = await openConflictEditor();
  await triggerEditorConflict("First");
  fireEvent.click(screen.getByRole("button", { name: "Show their version" }));
  await screen.findByText("This is the newer version. Yours is still here.");
  await triggerEditorConflict("Second");
  vi.mocked(DataPageDraftClient.createPageCopy).mockResolvedValue(
    "copy" as DataPageIdentity["dataPageId"],
  );
  act(() => {
    void router.navigate({ href: "/next" });
  });
  const dialog = await screen.findByRole("dialog");
  expect(within(dialog).getByText("Keep your 2 versions?")).toBeTruthy();
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Keep them as copies" }),
  );
  await screen.findByText("Destination");
  expect(DataPageDraftClient.createPageCopy).toHaveBeenCalledTimes(2);
  expect(onCopiesSaved).toHaveBeenCalledWith([
    { dataPageId: "copy", name: "Meals (copy)", missingPictureCount: 0 },
    { dataPageId: "copy", name: "Meals (copy)", missingPictureCount: 0 },
  ]);
});
