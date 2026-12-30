/**
 * Guards workspace/user ownership, single-use semantics, and concurrent
 * same-text isolation across `decideIfDataCanCrossBoundary`, `PendingAcks`,
 * `DictionarySuggestions`, and `runRegionModelAssist`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stringifyDictionarySuggestionsRequest } from "$/agent/dictionarySuggestions/dictionarySuggestionsPrompt";
import { decideIfDataCanCrossBoundary } from "@/components/privacy/privacy-helpers/decideIfDataCanCrossBoundary";
import { PendingAcks } from "@/components/privacy/privacy-helpers/PendingAcks";
import { SessionSecret } from "@/components/privacy/privacy-helpers/SessionSecret";
import { SAMPLE_LABELS_REQUEST } from "@/lib/dataDictionaries/DictionarySuggestions/__tests__/DictionarySuggestions.fixtures";
import { DictionarySuggestions } from "@/lib/dataDictionaries/DictionarySuggestions/DictionarySuggestions";
import { runRegionModelAssist } from "@/views/DataManagerApp/DataImportView/ManualUploadView/PdfTablePicker/runRegionModelAssist/runRegionModelAssist";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ConsentDecision } from "@/components/privacy/ConsentModal/ConsentModal";
import type {
  ExtractedTable,
  PageGeometry,
  PdfRegion,
} from "@/workers/pdfSniff/pdfSniff.types";

type OpenedModal = {
  children: { props: { onClose: (decision: ConsentDecision) => void } };
};

const { openModalMock, recordConsentMock, apiPostMock } = vi.hoisted(() => {
  return {
    openModalMock: vi.fn<(modal: OpenedModal) => string>(),
    recordConsentMock: vi.fn(),
    apiPostMock: vi.fn(),
  };
});

let tokenCounter = 0;

vi.mock("@mantine/modals", () => {
  return { modals: { open: openModalMock, close: vi.fn() } };
});
vi.mock("@/components/privacy/ConsentModal/ConsentModal", () => {
  return { ConsentModal: vi.fn() };
});
vi.mock(
  "@/clients/privacy/ConsentAuditEntryClient/ConsentAuditEntryClient",
  () => {
    return {
      ConsentAuditEntryClient: { recordConsentDecision: recordConsentMock },
    };
  },
);
vi.mock("@/components/privacy/privacy-helpers/SessionSecret", () => {
  return {
    SessionSecret: {
      hashTextPayload: vi.fn(async (text: string) => {
        return `hash:${text}`;
      }),
      issueAckToken: vi.fn(
        async (options: {
          workspaceId: string;
          userId: string;
          payloadHash: string;
        }) => {
          tokenCounter += 1;
          return `tok-${tokenCounter}:${options.workspaceId}:${options.userId}`;
        },
      ),
    },
  };
});
vi.mock("@/clients/APIClient", () => {
  return { APIClient: { post: apiPostMock } };
});

const WS_A = "ws-a" as Workspace.Id;
const WS_B = "ws-b" as Workspace.Id;
const REGION_TEXT = "There were 12 cases in Kassala.";
const PAGE: PageGeometry = {
  pageIndex: 0,
  width: 595,
  height: 842,
  textItems: [
    {
      text: REGION_TEXT,
      x: 50,
      y: 700,
      width: 150,
      height: 10,
      fontName: "F1",
      unmappedCharRatio: 0,
    },
  ],
  rules: [],
  marks: [],
  marksTruncated: false,
  looksScanned: false,
};
const REGION: PdfRegion = {
  id: "r1",
  label: "Highlights",
  shape: "prose_measures",
  detectionMode: "manual",
  fragments: [{ page: 0, bbox: [40, 650, 400, 750] }],
  options: {},
};
const RULE_TABLE: ExtractedTable = {
  regionId: "r1",
  cells: [["subject", "metric", "value", "unit", "source_text"]],
  headerRows: 1,
  flags: [],
  extractedBy: "rules",
  rowProvenance: [],
};

describe("pending ack ownership and concurrency", () => {
  beforeEach(() => {
    tokenCounter = 0;
    openModalMock.mockReturnValue("modal-id");
    recordConsentMock.mockResolvedValue(undefined);
    apiPostMock.mockResolvedValue({ responseText: "[]", model: "test-model" });
  });

  afterEach(() => {
    vi.useRealTimers();
    PendingAcks.clearAll();
    vi.clearAllMocks();
  });

  it("keeps concurrent same-text DictionarySuggestions approvals bound to each caller's own token", async () => {
    const firstAudit = Promise.withResolvers<void>();
    recordConsentMock.mockReturnValueOnce(firstAudit.promise);
    const first = DictionarySuggestions.approveRequest({
      request: SAMPLE_LABELS_REQUEST,
      workspaceId: WS_A,
      userId: "u-1",
      isConsentConfirmed: false,
    });
    const second = DictionarySuggestions.approveRequest({
      request: SAMPLE_LABELS_REQUEST,
      workspaceId: WS_B,
      userId: "u-2",
      isConsentConfirmed: false,
    });
    await vi.waitFor(() => {
      expect(openModalMock).toHaveBeenCalledTimes(2);
    });
    openModalMock.mock.calls[0]![0].children.props.onClose({
      action: "send",
    });
    await vi.waitFor(() => {
      expect(recordConsentMock).toHaveBeenCalledTimes(1);
    });
    openModalMock.mock.calls[1]![0].children.props.onClose({
      action: "send",
    });
    const secondResult = await second;
    firstAudit.resolve();
    const firstResult = await first;

    expect(firstResult).toEqual({
      type: "approved",
      ackToken: "tok-1:ws-a:u-1",
    });
    expect(secondResult).toEqual({
      type: "approved",
      ackToken: "tok-2:ws-b:u-2",
    });
  });

  it("keeps concurrent same-user same-text DictionarySuggestions approvals from stealing the later token", async () => {
    const firstAudit = Promise.withResolvers<void>();
    recordConsentMock.mockReturnValueOnce(firstAudit.promise);
    const text = stringifyDictionarySuggestionsRequest(SAMPLE_LABELS_REQUEST);
    const first = DictionarySuggestions.approveRequest({
      request: SAMPLE_LABELS_REQUEST,
      workspaceId: WS_A,
      userId: "u-1",
      isConsentConfirmed: false,
    });
    await vi.waitFor(() => {
      expect(openModalMock).toHaveBeenCalledTimes(1);
    });
    openModalMock.mock.calls[0]![0].children.props.onClose({
      action: "send",
    });
    await vi.waitFor(() => {
      expect(recordConsentMock).toHaveBeenCalledTimes(1);
    });

    const laterConsent = decideIfDataCanCrossBoundary({
      text,
      context: "dictionary_suggestions",
      workspaceId: WS_A,
      userId: "u-1",
      explicitConsentRequired: true,
    });
    await vi.waitFor(() => {
      expect(openModalMock).toHaveBeenCalledTimes(2);
    });
    openModalMock.mock.calls[1]![0].children.props.onClose({
      action: "send",
    });
    await laterConsent;

    firstAudit.resolve();
    const firstResult = await first;
    expect(firstResult).toEqual({
      type: "approved",
      ackToken: "tok-1:ws-a:u-1",
    });
  });

  it("keeps concurrent same-text PDF region assist approvals scoped to each owner's own token", async () => {
    const firstAudit = Promise.withResolvers<void>();
    recordConsentMock.mockReturnValueOnce(firstAudit.promise);
    const first = runRegionModelAssist({
      pages: [PAGE],
      region: REGION,
      ruleTable: RULE_TABLE,
      workspaceId: WS_A,
      userId: "u-1",
    });
    await vi.waitFor(() => {
      expect(openModalMock).toHaveBeenCalledTimes(1);
    });
    openModalMock.mock.calls[0]![0].children.props.onClose({
      action: "send",
    });
    await vi.waitFor(() => {
      expect(recordConsentMock).toHaveBeenCalledTimes(1);
    });

    const second = runRegionModelAssist({
      pages: [PAGE],
      region: REGION,
      ruleTable: RULE_TABLE,
      workspaceId: WS_A,
      userId: "u-2",
    });
    await vi.waitFor(() => {
      expect(openModalMock).toHaveBeenCalledTimes(2);
    });
    openModalMock.mock.calls[1]![0].children.props.onClose({
      action: "send",
    });
    await second;
    firstAudit.resolve();
    await first;

    expect(apiPostMock.mock.calls[0]![0].body.ackToken).toBe("tok-2:ws-a:u-2");
    expect(apiPostMock.mock.calls[1]![0].body.ackToken).toBe("tok-1:ws-a:u-1");
  });

  it("enforces single-use, owner scoping, empty-owner rejection, and 5-minute expiry", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    const ownerA = { workspaceId: "ws-a", userId: "u-1", text: "hello" };
    await PendingAcks.registerAck({ ...ownerA, ackToken: "tok-a" });
    await PendingAcks.registerAck({
      workspaceId: "",
      userId: "u-1",
      text: "hello",
      ackToken: "tok-empty",
    });

    expect(
      await PendingAcks.consumeAckForText({ ...ownerA, workspaceId: "ws-b" }),
    ).toBeUndefined();
    expect(
      await PendingAcks.consumeAckForText({ ...ownerA, userId: "u-2" }),
    ).toBeUndefined();
    expect(
      await PendingAcks.consumeAckForText({ ...ownerA, workspaceId: "" }),
    ).toBeUndefined();
    expect(await PendingAcks.consumeAckForText(ownerA)).toBe("tok-a");
    expect(await PendingAcks.consumeAckForText(ownerA)).toBeUndefined();

    await PendingAcks.registerAck({ ...ownerA, ackToken: "tok-exp" });
    vi.advanceTimersByTime(5 * 60 * 1000 + 1);
    expect(await PendingAcks.consumeAckForText(ownerA)).toBeUndefined();
  });

  it("prevents a prepared claim from taking a token registered while hashing or afterward", async () => {
    const owner = { workspaceId: "ws-a", userId: "u-1", text: "shared" };
    const slowHash = Promise.withResolvers<string>();
    vi.mocked(SessionSecret.hashTextPayload).mockReturnValueOnce(
      slowHash.promise,
    );
    const emptyClaimPromise = PendingAcks.prepareAckForText(owner);
    await PendingAcks.registerAck({ ...owner, ackToken: "tok-first" });
    slowHash.resolve("hash:shared");
    const emptyClaim = await emptyClaimPromise;
    expect(emptyClaim()).toBeUndefined();

    const firstClaim = await PendingAcks.prepareAckForText(owner);
    await PendingAcks.registerAck({ ...owner, ackToken: "tok-second" });
    expect(firstClaim()).toBe("tok-first");
    expect(firstClaim()).toBeUndefined();
    expect(await PendingAcks.consumeAckForText(owner)).toBe("tok-second");
  });
});
