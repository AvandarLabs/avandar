// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  beginCaseActivityAttempt,
  clearCaseActivityDraft,
  clearPostedCaseActivityDraft,
  loadCaseActivityDraft,
  saveCaseActivityDraft,
  subscribeToPostedCaseActivity,
} from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/caseActivityDraftStorage";
import type { RichTextDocument } from "$/models/RichTextDocument/RichTextDocument";
import type { CaseActivityAttempt } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/caseActivityDraftStorage";

const CASE_ONE = { userId: "u1", workspaceId: "w1", individualId: "i1" };
const CASE_TWO = { ...CASE_ONE, individualId: "i2" };

const STORAGE_NAME = "ava:case-activity-draft:u1:w1:i1";

function _document(text: string): RichTextDocument.T {
  return {
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  };
}

const DRAFT = _document("draft");

function _beginAttempt(text: string): Promise<CaseActivityAttempt> {
  return beginCaseActivityAttempt(CASE_ONE, {
    document: _document(text),
    bodyText: text,
  });
}

afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe("caseActivityDraftStorage", () => {
  it("saves, loads, and clears a draft per case", () => {
    saveCaseActivityDraft(CASE_ONE, DRAFT);
    expect(loadCaseActivityDraft(CASE_ONE)).toEqual({ document: DRAFT });
    expect(loadCaseActivityDraft(CASE_TWO)).toBeUndefined();
    clearCaseActivityDraft(CASE_ONE);
    expect(loadCaseActivityDraft(CASE_ONE)).toBeUndefined();
  });

  it("keeps each member's draft for the same case apart", () => {
    saveCaseActivityDraft(CASE_ONE, DRAFT);
    expect(window.localStorage.getItem(STORAGE_NAME)).not.toBeNull();
    expect(
      loadCaseActivityDraft({ ...CASE_ONE, userId: "u2" }),
    ).toBeUndefined();
  });

  it("forgets the draft when the saved document has no text", () => {
    saveCaseActivityDraft(CASE_ONE, DRAFT);
    saveCaseActivityDraft(CASE_ONE, {
      type: "doc",
      content: [{ type: "paragraph" }],
    });
    expect(window.localStorage.getItem(STORAGE_NAME)).toBeNull();
  });

  it("loads a stored value that is only a document as a draft without an attempt", () => {
    window.localStorage.setItem(STORAGE_NAME, JSON.stringify(DRAFT));
    expect(loadCaseActivityDraft(CASE_ONE)).toEqual({ document: DRAFT });
  });

  it("drops an attempt that cannot be read and keeps the document", () => {
    window.localStorage.setItem(
      STORAGE_NAME,
      JSON.stringify({ document: DRAFT, attempt: { intention: "nope" } }),
    );
    expect(loadCaseActivityDraft(CASE_ONE)).toEqual({ document: DRAFT });
  });

  it("stores the attempt with its document before it answers", async () => {
    const attempt = await _beginAttempt("draft");
    expect(attempt).toEqual({
      intention: {
        operationId: expect.any(String),
        recordId: expect.any(String),
      },
      body: DRAFT,
      bodyText: "draft",
      bodySchemaVersion: 1,
    });
    expect(JSON.parse(window.localStorage.getItem(STORAGE_NAME)!)).toEqual({
      document: DRAFT,
      attempt,
    });
  });

  it("keeps the attempt beside newer text and uses it for the same text", async () => {
    const attempt = await _beginAttempt("draft");
    saveCaseActivityDraft(CASE_ONE, _document("draft 2"));
    expect(loadCaseActivityDraft(CASE_ONE)).toEqual({
      document: _document("draft 2"),
      attempt,
    });
    expect(await _beginAttempt("draft")).toEqual(attempt);
  });

  it("ends the attempt when the box is emptied", async () => {
    const attempt = await _beginAttempt("draft");
    saveCaseActivityDraft(CASE_ONE, { type: "doc", content: [] });
    expect((await _beginAttempt("draft")).intention).not.toEqual(
      attempt.intention,
    );
  });

  it("clears the draft after a post only while it holds the posted text", async () => {
    const attempt = await _beginAttempt("draft");
    saveCaseActivityDraft(CASE_ONE, _document("newer"));
    await clearPostedCaseActivityDraft(CASE_ONE, attempt);
    expect(loadCaseActivityDraft(CASE_ONE)).toEqual({
      document: _document("newer"),
    });
    await clearPostedCaseActivityDraft(CASE_ONE, await _beginAttempt("newer"));
    expect(loadCaseActivityDraft(CASE_ONE)).toBeUndefined();
  });

  it("keeps the attempt of newer text when an earlier post succeeds", async () => {
    const earlier = await _beginAttempt("draft");
    const later = await _beginAttempt("newer");
    await clearPostedCaseActivityDraft(CASE_ONE, earlier);
    expect(loadCaseActivityDraft(CASE_ONE)?.attempt).toEqual(later);
  });

  it("tells only listeners for the same person and case what was posted", async () => {
    const [onSame, onOtherCase, onOtherPerson, onStopped] = [
      vi.fn(),
      vi.fn(),
      vi.fn(),
      vi.fn(),
    ];
    const unsubscribes = [
      subscribeToPostedCaseActivity({ ...CASE_ONE }, onSame),
      subscribeToPostedCaseActivity(CASE_TWO, onOtherCase),
      subscribeToPostedCaseActivity({ ...CASE_ONE, userId: "u2" }, onOtherPerson),
    ];
    subscribeToPostedCaseActivity(CASE_ONE, onStopped)();

    await clearPostedCaseActivityDraft(CASE_ONE, await _beginAttempt("draft"));

    expect(onSame.mock.calls).toEqual([[DRAFT]]);
    expect(onOtherCase).not.toHaveBeenCalled();
    expect(onOtherPerson).not.toHaveBeenCalled();
    expect(onStopped).not.toHaveBeenCalled();
    unsubscribes.forEach((unsubscribe) => {
      unsubscribe();
    });
  });

  it("returns nothing instead of throwing when storage is unavailable", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(loadCaseActivityDraft(CASE_ONE)).toBeUndefined();
  });

  it("ignores a stored value that is not a document", () => {
    window.localStorage.setItem(STORAGE_NAME, '{"type":"nope"}');
    expect(loadCaseActivityDraft(CASE_ONE)).toBeUndefined();
  });
});
