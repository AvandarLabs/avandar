// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@/test-utils";
import { CaseActivityDraftStorage } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/CaseActivityDraftStorage/CaseActivityDraftStorage";
import { useCaseActivityDraft } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/useCaseActivityDraft/useCaseActivityDraft";
import type { Individual } from "$/models/ontology/Individual/Individual";
import type { RichTextDocument } from "$/models/RichTextDocument/RichTextDocument";
import type { Workspace } from "$/models/Workspace/Workspace";

vi.mock("@/hooks/users/useCurrentUser", () => {
  return {
    useCurrentUser: () => {
      return { id: "u1" };
    },
  };
});

/** Where the hook stores a case's draft for the signed-in member, u1. */
function _scope(individualId: string) {
  return { userId: "u1", workspaceId: "w1", individualId };
}

function _document(text: string): RichTextDocument.T {
  return {
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  };
}

function _renderDraft() {
  return renderHook(() => {
    return useCaseActivityDraft("w1" as Workspace.Id, "i1" as Individual.Id);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  window.localStorage.clear();
});

describe("useCaseActivityDraft", () => {
  it("waits for typing to pause before saving the draft", () => {
    const { result } = _renderDraft();
    act(() => {
      result.current.saveDraft(_document("first"));
      result.current.saveDraft(_document("first words"));
    });
    expect(CaseActivityDraftStorage.load(_scope("i1"))).toBeUndefined();
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(CaseActivityDraftStorage.load(_scope("i1"))).toEqual({
      document: _document("first words"),
    });
  });

  it("saves a pending draft when the composer goes away", () => {
    const { result, unmount } = _renderDraft();
    act(() => {
      result.current.saveDraft(_document("half a thought"));
    });
    unmount();
    expect(CaseActivityDraftStorage.load(_scope("i1"))).toEqual({
      document: _document("half a thought"),
    });
  });

  it("stores the text that is posted without waiting for a pause", async () => {
    const { result } = _renderDraft();
    act(() => {
      result.current.saveDraft(_document("posted"));
    });
    const attempt = await result.current.beginAttempt({
      document: _document("posted"),
      plainText: "posted",
    });
    expect(CaseActivityDraftStorage.load(_scope("i1"))).toEqual({
      document: _document("posted"),
      attempt,
    });
  });

  it("finds the attempt of a box that was closed before its answer", async () => {
    const { result, unmount } = _renderDraft();
    const attempt = await result.current.beginAttempt({
      document: _document("posted"),
      plainText: "posted",
    });
    unmount();
    const { result: reopened } = _renderDraft();
    expect(
      await reopened.current.beginAttempt({
        document: _document("posted"),
        plainText: "renamed",
      }),
    ).toEqual(attempt);
  });

  it("forgets the draft once the update it holds is posted", async () => {
    const { result } = _renderDraft();
    act(() => {
      result.current.saveDraft(_document("posted"));
    });
    const attempt = await result.current.beginAttempt({
      document: _document("posted"),
      plainText: "posted",
    });
    await act(async () => {
      result.current.clearPostedDraft(attempt);
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(CaseActivityDraftStorage.load(_scope("i1"))).toBeUndefined();
  });

  it("never writes one case's text into another after a switch", async () => {
    const { result, rerender } = renderHook(
      ({ individualId }) => {
        return useCaseActivityDraft("w1" as Workspace.Id, individualId);
      },
      { initialProps: { individualId: "i1" as Individual.Id } },
    );
    const firstCaseDraft = result.current;
    const earlierAttempt = await firstCaseDraft.beginAttempt({
      document: _document("posted earlier"),
      plainText: "posted earlier",
    });
    act(() => {
      firstCaseDraft.saveDraft(_document("first case"));
    });
    rerender({ individualId: "i2" as Individual.Id });
    act(() => {
      result.current.saveDraft(_document("second case"));
      // A post on the first case finishes after the switch.
      firstCaseDraft.clearPostedDraft(earlierAttempt);
    });
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(CaseActivityDraftStorage.load(_scope("i1"))).toEqual({
      document: _document("first case"),
    });
    expect(CaseActivityDraftStorage.load(_scope("i2"))).toEqual({
      document: _document("second case"),
    });
  });
});
