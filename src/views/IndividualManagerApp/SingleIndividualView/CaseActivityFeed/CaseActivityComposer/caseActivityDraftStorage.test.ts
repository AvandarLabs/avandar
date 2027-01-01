// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  beginCaseActivityAttempt,
  clearPostedCaseActivityDraft,
  forgetEmptiedCaseActivityDraft,
  loadCaseActivityDraft,
  replaceCaseActivityAttempt,
  saveCaseActivityDraft,
} from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/caseActivityDraftStorage";
import { PostedCaseActivity } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/PostedCaseActivity/PostedCaseActivity";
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
const EMPTY_BOX: RichTextDocument.T = {
  type: "doc",
  content: [{ type: "paragraph" }],
};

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
  it("loads a saved draft only for its own case", () => {
    saveCaseActivityDraft(CASE_ONE, DRAFT);
    expect(loadCaseActivityDraft(CASE_ONE)).toEqual({ document: DRAFT });
    expect(loadCaseActivityDraft(CASE_TWO)).toBeUndefined();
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
    saveCaseActivityDraft(CASE_ONE, EMPTY_BOX);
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

  it("keeps the attempt when the box is emptied and uses it for the same text", async () => {
    const attempt = await _beginAttempt("draft");
    saveCaseActivityDraft(CASE_ONE, EMPTY_BOX);
    expect(loadCaseActivityDraft(CASE_ONE)).toEqual({
      document: EMPTY_BOX,
      attempt,
    });
    expect(await _beginAttempt("draft")).toEqual(attempt);
  });

  it("stores nothing once the attempt of an emptied box succeeds", async () => {
    const attempt = await _beginAttempt("draft");
    saveCaseActivityDraft(CASE_ONE, EMPTY_BOX);
    await clearPostedCaseActivityDraft(CASE_ONE, attempt);
    expect(window.localStorage.getItem(STORAGE_NAME)).toBeNull();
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

  it("keeps a later attempt when the box holds the text of an earlier post that succeeds", async () => {
    const earlier = await _beginAttempt("draft");
    const later = await _beginAttempt("newer");
    saveCaseActivityDraft(CASE_ONE, DRAFT);
    await clearPostedCaseActivityDraft(CASE_ONE, earlier);
    expect(loadCaseActivityDraft(CASE_ONE)).toEqual({
      document: EMPTY_BOX,
      attempt: later,
    });
  });

  it("stores which attempt a new one replaces", async () => {
    const replaced = await _beginAttempt("draft");
    const replacement = await replaceCaseActivityAttempt(CASE_ONE, {
      replaced,
      bodyText: "draft",
    });
    expect(replacement.replacedOperationId).toBe(
      replaced.intention.operationId,
    );
    expect(loadCaseActivityDraft(CASE_ONE)).toEqual({
      document: DRAFT,
      attempt: replacement,
    });
  });

  it("forgets an ended attempt that is still stored when it is posted again", async () => {
    const attempt = await _beginAttempt("draft");
    await clearPostedCaseActivityDraft(CASE_ONE, attempt);
    window.localStorage.setItem(
      STORAGE_NAME,
      JSON.stringify({ document: DRAFT, attempt }),
    );
    await clearPostedCaseActivityDraft(CASE_ONE, attempt);
    expect(window.localStorage.getItem(STORAGE_NAME)).toBeNull();
  });

  it("tells open boxes about a post without waiting for storage", async () => {
    const attempt = await _beginAttempt("draft");
    const onPosted = vi.fn();
    const unsubscribe = PostedCaseActivity.subscribe(CASE_ONE, onPosted);
    const cleared = clearPostedCaseActivityDraft(CASE_ONE, attempt);
    expect(onPosted.mock.calls).toEqual([[DRAFT]]);
    await cleared;
    unsubscribe();
  });

  it("forgets an emptied box with its attempt, but not a draft with text", async () => {
    await _beginAttempt("draft");
    forgetEmptiedCaseActivityDraft(CASE_ONE);
    expect(loadCaseActivityDraft(CASE_ONE)?.document).toEqual(DRAFT);
    saveCaseActivityDraft(CASE_ONE, EMPTY_BOX);
    forgetEmptiedCaseActivityDraft(CASE_ONE);
    expect(window.localStorage.getItem(STORAGE_NAME)).toBeNull();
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
