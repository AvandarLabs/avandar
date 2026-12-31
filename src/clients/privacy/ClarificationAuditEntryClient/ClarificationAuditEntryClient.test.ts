import "fake-indexeddb/auto";
import { propEq } from "@avandar/utils";
import { InMemoryLocalProfiles } from "@sync/src/__tests__/InMemoryLocalProfiles";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LOCAL_STORE_HARNESSES } from "@/clients/localRecords/__tests__/LocalStoreHarnesses";
import { ClarificationAuditEntryParsers } from "@/models/privacy/ClarificationAuditEntry/ClarificationAuditEntryParsers";
import { createClarificationAuditEntryClient } from "./ClarificationAuditEntryClient";
import type { ChatClarifyRequest } from "$/types/chat.types";
import type { ClarificationAuditEntry } from "@/models/privacy/ClarificationAuditEntry/ClarificationAuditEntry";

const NOW = new Date("2026-07-27T12:00:00.000Z").getTime();

function _createRequest(
  overrides: Partial<ChatClarifyRequest> = {},
): ChatClarifyRequest {
  return {
    question: "Which region should the report cover?",
    rationale: "The report needs a region.",
    responseShape: {
      kind: "fixed_options",
      options: ["North", "South"],
      multi: false,
    },
    turnNumber: 1,
    ...overrides,
  };
}

function _createEntry(
  overrides: Partial<ClarificationAuditEntry.T> = {},
): ClarificationAuditEntry.T {
  return {
    id: crypto.randomUUID() as ClarificationAuditEntry.Id,
    workspaceId: "workspace-1",
    userId: "user-1",
    threadId: null,
    timestamp: NOW,
    turnNumber: 1,
    responseShape: "free_text",
    questionLengthChars: 20,
    rationaleProvided: false,
    optionsCount: null,
    outcome: "answered",
    biasReprompts: 0,
    timeToAnswerMs: null,
    ledToSuccessfulSql: null,
    patternLocale: "en",
    ...overrides,
  };
}

describe.each(LOCAL_STORE_HARNESSES)(
  "ClarificationAuditEntryClient on $name",
  (harness) => {
    let client: ReturnType<typeof createClarificationAuditEntryClient>;

    const getRow = async (id: ClarificationAuditEntry.Id) => {
      return (await harness.getRows("ClarificationAuditEntry")).find(
        propEq("id", id),
      );
    };

    beforeEach(async () => {
      await harness.reset();
      client = createClarificationAuditEntryClient(harness.open("user-1"));
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(NOW);
    });

    afterEach(() => {
      vi.restoreAllMocks();
      vi.useRealTimers();
    });

    it("records fixed-option request metadata", async () => {
      const parserSpy = vi.spyOn(
        ClarificationAuditEntryParsers,
        "fromModelInsertToDBInsert",
      );

      await client.recordShown({
        workspaceId: "workspace-1",
        threadId: "thread-1",
        request: _createRequest(),
      });

      expect(await harness.getRows("ClarificationAuditEntry")).toEqual([
        expect.objectContaining({
          workspaceId: "workspace-1",
          threadId: "thread-1",
          responseShape: "fixed_options_single",
          optionsCount: 2,
          questionLengthChars: 37,
          rationaleProvided: true,
          timestamp: NOW,
        }),
      ]);
      expect(parserSpy).toHaveBeenCalledOnce();
    });

    it("records discovery requests with an unknown option count", async () => {
      await client.recordShown({
        workspaceId: "workspace-1",
        request: _createRequest({
          responseShape: {
            kind: "discovery",
            query: "select distinct region from sales",
            column: "region",
            multi: true,
            candidateValues: ["North"],
          },
        }),
      });

      expect(await harness.getRows("ClarificationAuditEntry")).toEqual([
        expect.objectContaining({
          responseShape: "discovery_multi",
          optionsCount: null,
        }),
      ]);
    });

    it("settles an outcome with elapsed answer time", async () => {
      const id = await client.recordShown({
        workspaceId: "workspace-1",
        request: _createRequest(),
      });
      vi.setSystemTime(NOW + 500);
      const parserSpy = vi.spyOn(
        ClarificationAuditEntryParsers,
        "fromModelUpdateToDBUpdate",
      );

      await client.recordOutcome({
        id,
        outcome: "cancelled",
      });

      expect(await getRow(id)).toMatchObject({
        outcome: "cancelled",
        timeToAnswerMs: 500,
      });
      expect(parserSpy).toHaveBeenCalledWith({
        outcome: "cancelled",
        timeToAnswerMs: 500,
      });
    });

    it("settles an unknown pending entry without elapsed answer time", async () => {
      const id = crypto.randomUUID() as ClarificationAuditEntry.Id;
      await harness.seed("ClarificationAuditEntry", [_createEntry({ id })]);

      await client.recordOutcome({
        id,
        outcome: "cap_reached",
      });

      expect(await getRow(id)).toMatchObject({
        outcome: "cap_reached",
        timeToAnswerMs: null,
      });
    });

    it("lists only workspace entries with newest first", async () => {
      const parserSpy = vi.spyOn(
        ClarificationAuditEntryParsers,
        "fromDBReadToModelRead",
      );
      await harness.seed("ClarificationAuditEntry", [
        _createEntry({ timestamp: NOW - 1 }),
        _createEntry({ timestamp: NOW - 3 }),
        _createEntry({ timestamp: NOW - 2 }),
        _createEntry({ workspaceId: "workspace-2" }),
      ]);

      expect(
        (await client.listClarificationLog("workspace-1")).map((entry) => {
          return entry.timestamp;
        }),
      ).toEqual([NOW - 1, NOW - 2, NOW - 3]);
      expect(parserSpy).toHaveBeenCalledTimes(3);
    });

    it("rejects invalid rows read from IndexedDB", async () => {
      await harness.seed("ClarificationAuditEntry", [
        {
          ..._createEntry(),
          outcome: "invalid",
        },
      ]);

      await expect(client.listClarificationLog("workspace-1")).rejects.toThrow(
        "[ClarificationAuditEntry:DBReadSchema]",
      );
    });

    it("does not reject when audit record or outcome writes fail", async () => {
      const recordWarning = vi
        .spyOn(console, "warn")
        .mockImplementation(() => {});
      const failing = InMemoryLocalProfiles.createFailingStore(
        harness.open("user-1"),
      );
      client = createClarificationAuditEntryClient(failing.store);
      const add = failing.failNextWrite();

      const id = await client.recordShown({
        workspaceId: "workspace-1",
        request: _createRequest(),
      });

      await harness.seed("ClarificationAuditEntry", [_createEntry({ id })]);
      const update = failing.failNextWrite();
      await expect(
        client.recordOutcome({ id, outcome: "answered" }),
      ).resolves.toBeUndefined();

      expect(add).toHaveBeenCalledOnce();
      expect(id).toEqual(expect.any(String));
      expect(update).toHaveBeenCalledOnce();
      expect(recordWarning).toHaveBeenCalledTimes(2);
    });
  },
);
