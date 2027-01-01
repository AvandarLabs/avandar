import { prop } from "@avandar/utils";
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LOCAL_STORE_HARNESSES } from "@/clients/localRecords/__tests__/LocalStoreHarnesses";
import { ConsentAuditEntryParsers } from "@/models/privacy/ConsentAuditEntry/ConsentAuditEntryParsers";
import { createConsentAuditEntryClient } from "./ConsentAuditEntryClient";
import type { ConsentAuditEntry } from "@/models/privacy/ConsentAuditEntry/ConsentAuditEntry";

const NOW = new Date("2026-07-27T12:00:00.000Z").getTime();
const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;

function _createEntry(
  overrides: Partial<ConsentAuditEntry.T> = {},
): ConsentAuditEntry.T {
  return {
    id: crypto.randomUUID() as ConsentAuditEntry.Id,
    workspaceId: "workspace-1",
    userId: "user-1",
    threadId: null,
    timestamp: NOW,
    decision: "approved",
    context: "user_message_text",
    mode: "clean",
    detectedPii: [],
    detectedBias: [],
    sourceColumn: null,
    valueCount: 0,
    contentLengthChars: null,
    warningShown: [],
    warningDismissed: [],
    suggestionUsed: null,
    patternLocale: "en",
    detectorVersion: "1.0.0",
    medicalTierTriggeredBy: null,
    typedConfirmationCorrect: null,
    ackTokenNonce: null,
    ...overrides,
  };
}

describe.each(LOCAL_STORE_HARNESSES)(
  "ConsentAuditEntryClient on $name",
  (harness) => {
    let client: ReturnType<typeof createConsentAuditEntryClient>;

    beforeEach(async () => {
      await harness.reset();
      client = createConsentAuditEntryClient(harness.open("user-1"));
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(NOW);
    });

    afterEach(() => {
      vi.restoreAllMocks();
      vi.useRealTimers();
    });

    it("records computed warnings and consent metadata", async () => {
      const parserSpy = vi.spyOn(
        ConsentAuditEntryParsers,
        "fromModelInsertToDBInsert",
      );

      await client.recordConsentDecision({
        workspaceId: "workspace-1",
        userId: "user-1",
        threadId: "thread-1",
        context: "user_message_text",
        decision: "cancelled",
        mode: "composite",
        detectedPii: ["email"] as const,
        detectedBias: ["gender"] as const,
        sourceColumn: "notes",
        valueCount: 3,
        contentLengthChars: 42,
        isMedical: true,
        typedConfirmationCorrect: false,
        ackTokenNonce: "nonce-1",
      });

      expect(await harness.getRows("ConsentAuditEntry")).toEqual([
        expect.objectContaining({
          workspaceId: "workspace-1",
          userId: "user-1",
          threadId: "thread-1",
          timestamp: NOW,
          decision: "cancelled",
          context: "user_message_text",
          mode: "composite",
          detectedPii: ["email"],
          detectedBias: ["gender"],
          sourceColumn: "notes",
          valueCount: 3,
          contentLengthChars: 42,
          warningShown: ["pii", "bias", "medical"],
          warningDismissed: ["pii", "bias", "medical"],
          suggestionUsed: false,
          patternLocale: "en",
          detectorVersion: "1.0.0",
          medicalTierTriggeredBy: "column",
          typedConfirmationCorrect: false,
          ackTokenNonce: "nonce-1",
        }),
      ]);
      expect(parserSpy).toHaveBeenCalledOnce();
    });

    it("excludes entries older than the default 90-day retention window", async () => {
      await harness.seed("ConsentAuditEntry", [
        _createEntry({ timestamp: NOW - 90 * DAY_IN_MILLISECONDS - 1 }),
        _createEntry({ timestamp: NOW - 90 * DAY_IN_MILLISECONDS + 1 }),
      ]);

      expect(await client.listConsentLog()).toHaveLength(1);
    });

    it("composes workspace, context, and decision filters", async () => {
      await harness.seed("ConsentAuditEntry", [
        _createEntry({
          workspaceId: "workspace-1",
          context: "user_message_text",
          decision: "approved",
        }),
        _createEntry({
          workspaceId: "workspace-2",
          context: "user_message_text",
          decision: "approved",
        }),
        _createEntry({
          workspaceId: "workspace-1",
          context: "discovery_clarification",
          decision: "approved",
        }),
        _createEntry({
          workspaceId: "workspace-1",
          context: "user_message_text",
          decision: "cancelled",
        }),
      ]);

      const entries = await client.listConsentLog({
        workspaceId: "workspace-1",
        context: "user_message_text",
        decision: "approved",
      });

      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({
        workspaceId: "workspace-1",
        context: "user_message_text",
        decision: "approved",
      });
    });

    it("returns newest entries first", async () => {
      const parserSpy = vi.spyOn(
        ConsentAuditEntryParsers,
        "fromDBReadToModelRead",
      );
      await harness.seed("ConsentAuditEntry", [
        _createEntry({ timestamp: NOW - 1 }),
        _createEntry({ timestamp: NOW - 3 }),
        _createEntry({ timestamp: NOW - 2 }),
      ]);

      expect((await client.listConsentLog()).map(prop("timestamp"))).toEqual([
        NOW - 1,
        NOW - 2,
        NOW - 3,
      ]);
      expect(parserSpy).toHaveBeenCalledTimes(3);
    });

    it("rejects invalid rows read from IndexedDB", async () => {
      await harness.seed("ConsentAuditEntry", [
        {
          ..._createEntry(),
          decision: "invalid",
        },
      ]);

      await expect(client.listConsentLog()).rejects.toThrow(
        "[ConsentAuditEntry:DBReadSchema]",
      );
    });

    it("clears every consent audit entry", async () => {
      await harness.seed("ConsentAuditEntry", [_createEntry(), _createEntry()]);

      await client.clearConsentLog();

      expect(await harness.getRows("ConsentAuditEntry")).toHaveLength(0);
    });
  },
);
