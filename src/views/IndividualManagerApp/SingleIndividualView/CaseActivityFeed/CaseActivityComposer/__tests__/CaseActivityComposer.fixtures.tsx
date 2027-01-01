import { SyncBindError } from "@avandar/sync";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, vi } from "vitest";
import { richTextToPlainText } from "$/models/RichTextDocument/RichTextDocument";
import { CommentClient } from "@/clients/comments/CommentClient";
import { act, fireEvent, screen, waitFor } from "@/test-utils";
import { CaseActivityComposer } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/CaseActivityComposer";
import { makeDocumentFromText } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/__tests__/CaseActivityDocument.fixtures";
import type { Comment } from "$/models/comments/Comment/Comment";
import type { Individual } from "$/models/ontology/Individual/Individual";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { Editor, TiptapEditorHTMLElement } from "@tiptap/core";
import type { ReactElement, ReactNode } from "react";
import type { MockInstance } from "vitest";

/** Gives the composer a query client of its own. */
export function wrapper({ children }: { children: ReactNode }): ReactElement {
  return (
    <QueryClientProvider client={new QueryClient()}>
      {children}
    </QueryClientProvider>
  );
}

/** The composer of the first case. */
export const COMPOSER = (
  <CaseActivityComposer
    workspaceId={"w1" as Workspace.Id}
    individualId={"i1" as Individual.Id}
    mentionCandidates={[]}
  />
);

/** The composer of a second case. */
export const OTHER_CASE_COMPOSER = (
  <CaseActivityComposer
    workspaceId={"w1" as Workspace.Id}
    individualId={"i2" as Individual.Id}
    mentionCandidates={[]}
  />
);

/** What a repeated send finds when the comment was deleted since. */
export const DELETED_COMMENT = {
  deletedAt: "2027-01-01T09:00:00Z",
} as Comment.T;

/** What a repeated send finds when the server refused the first one since. */
export const REFUSAL = new SyncBindError({
  code: "operation_refused",
  message: "The server refused this operation on comments.",
});

/** Stores a draft that is only a document, for the first case. */
export function storeDraft(
  options: Readonly<{ userId: string; text: string }>,
): void {
  const { userId, text } = options;
  window.localStorage.setItem(
    `ava:case-activity-draft:${userId}:w1:i1`,
    JSON.stringify(makeDocumentFromText(text)),
  );
}

/** The text of the stored draft of the first case, if there is one. */
export function readDraftText(userId: string): string | undefined {
  const text = window.localStorage.getItem(
    `ava:case-activity-draft:${userId}:w1:i1`,
  );
  return text === null
    ? undefined
    : richTextToPlainText(JSON.parse(text).document);
}

/** The editor behind the box. */
export function getEditor(): Editor {
  const { editor } = screen.getByRole("textbox") as TiptapEditorHTMLElement;
  if (!editor) {
    throw new Error("The box has no editor");
  }
  return editor;
}

/** Types at the start of the box. */
export function typeInBox(text: string): void {
  act(() => {
    getEditor().commands.insertContentAt(1, text);
  });
}

/** Removes the first character of the box. */
export function deleteFirstCharacter(): void {
  act(() => {
    getEditor().commands.deleteRange({ from: 1, to: 2 });
  });
}

/**
 * Waits until the stored draft of the first case, for member `u1`, has this
 * text.
 */
export async function waitUntilDraftIs(text: string): Promise<void> {
  await waitFor(() => {
    expect(readDraftText("u1")).toBe(text);
  });
}

/** Watches the comment inserts. */
export function spyOnInsert(): MockInstance<typeof CommentClient.insert> {
  return vi.spyOn(CommentClient, "insert");
}

/** Watches the refresh of a feed, which starts once an answer was handled. */
export function spyOnFeedRefresh(): MockInstance<
  QueryClient["invalidateQueries"]
> {
  return vi.spyOn(QueryClient.prototype, "invalidateQueries");
}

/** Presses **Post** and waits until the insert got its answer. */
export async function postAndSettle(
  insert: MockInstance<typeof CommentClient.insert>,
): Promise<Parameters<typeof CommentClient.insert>[0]> {
  const callCount = insert.mock.calls.length;
  fireEvent.click(screen.getByRole("button", { name: "Post" }));
  await waitFor(() => {
    expect(insert).toHaveBeenCalledTimes(callCount + 1);
  });
  await act(async () => {
    await Promise.allSettled([insert.mock.results[callCount]?.value]);
  });
  await waitFor(() => {
    expect(screen.getByRole("textbox")).toHaveAttribute(
      "contenteditable",
      "true",
    );
  });
  return insert.mock.calls[callCount]![0];
}
