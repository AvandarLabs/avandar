import { Model } from "@avandar/models";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildChatSessionTitleExcerpt } from "$/agent/chatTitle/buildChatSessionTitleExcerpt";
import { HostedAnswerText } from "$/agent/HostedAnswerText/HostedAnswerText";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { APIClient } from "@/clients/APIClient";
import { runHostedChatPostTurn } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/chatModelTurnExecutors";
import { prepareTurnMessages } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/prepareTurnMessages";
import { dashboardEditCopy } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardEditCopy";
import { cleanup, render, screen } from "@/test-utils";
import {
  activateDashboardRenameLocale,
  readColdDashboardRenameReply,
  reloadDashboardRenameThread,
} from "./dashboardRenameHistory.fixtures";
import { DashboardRenameLegacyThread } from "./DashboardRenameLegacyThread";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { CreateChatModelAdapterOptions } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/createChatModelAdapter";
import type {
  ChatModelRunResult,
  ThreadMessageLike,
} from "@assistant-ui/react";

const TITLE = 'Q3". Cases_Alice';

afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await activateDashboardRenameLocale("en");
});

async function _postHostedMessages(
  prepared: Awaited<ReturnType<typeof prepareTurnMessages>>,
): Promise<{
  posted: string;
  titleMaskRef: { current?: (text: string) => string };
}> {
  const post = vi
    .spyOn(APIClient, "post")
    .mockResolvedValue(
      Model.make("ChatResponse", { assistantText: "Done" }) as never,
    );
  const titleMaskRef: { current?: (text: string) => string } = {};
  await runHostedChatPostTurn({
    adapterOptions: createPartialDoubleForTest<CreateChatModelAdapterOptions>({
      lastTurnRef: { current: undefined },
      titleMaskRef,
    }),
    workspaceId: "ws-1" as Workspace.Id,
    hostedChatMessages: prepared.hostedChatMessages,
    pageContext: Model.make("ChatPageContext", { app: "dashboards" }),
    sessionKind: "data",
    consentAcks: [],
    isGenerationStale: () => {
      return false;
    },
    applyResponseIfCurrent: async () => {
      return { content: [] };
    },
    runOfflineTurn: vi.fn(),
  });
  const body = post.mock.calls.at(-1)?.[0].body;
  return { posted: JSON.stringify(body), titleMaskRef };
}

async function _hostedConsumers(result: ChatModelRunResult) {
  const stored = reloadDashboardRenameThread(result);
  const prepared = await prepareTurnMessages({
    messages: stored,
    attachedRefs: [],
    workspaceId: "ws-1" as Workspace.Id,
    isAgentTurn: false,
  });
  const { posted, titleMaskRef } = await _postHostedMessages(prepared);
  return {
    posted,
    excerpt: buildChatSessionTitleExcerpt({
      messages: stored,
      mask: (text) => {
        return titleMaskRef.current?.(text) ?? text;
      },
      offlineAnswerText: "Offline answer",
    }),
    prepared,
    stored,
  };
}

describe.each(["en", "es"] as const)(
  "same-locale legacy rename consumers in %s",
  (locale) => {
    it.each(["applied", "unchanged", "pending"] as const)(
      "keeps a quote-period title private on POST, cold recap and title excerpt: %s",
      async (outcome) => {
        await activateDashboardRenameLocale(locale);
        const displayed = dashboardEditCopy({
          kind: "rename",
          title: TITLE,
          outcome,
        });
        if (locale === "es") {
          expect(displayed).toContain("panel");
        }
        const result = {
          content: [{ type: "text" as const, text: displayed }],
        };
        const hosted = await _hostedConsumers(result);
        const cold = await readColdDashboardRenameReply(result);
        [hosted.posted, hosted.excerpt, cold.prompt].forEach((outbound) => {
          expect.soft(outbound).not.toContain("Cases_Alice");
          expect.soft(outbound).not.toContain("Q3");
        });
        const assistant = hosted.stored.find((message) => {
          return message.role === "assistant";
        })!;
        render(
          <DashboardRenameLegacyThread
            messages={[assistant as ThreadMessageLike]}
          />,
        );
        expect(await screen.findByText(displayed)).toBeVisible();
        expect(hosted.prepared.localMessages[1]?.content).toBe(displayed);
        expect(JSON.stringify(hosted.stored)).toContain("Cases_Alice");
      },
    );

    it("replaces an entire recognizable confirmation when its final suffix is ambiguous", async () => {
      await activateDashboardRenameLocale(locale);
      const displayed = dashboardEditCopy({
        kind: "rename",
        title: TITLE,
        outcome: "unchanged",
      });
      if (locale === "es") {
        expect(displayed).toContain("panel");
      }
      const ambiguous = displayed.slice(0, displayed.lastIndexOf('"'));
      const result = { content: [{ type: "text" as const, text: ambiguous }] };
      const hosted = await _hostedConsumers(result);
      const cold = await readColdDashboardRenameReply(result);
      [hosted.posted, hosted.excerpt, cold.prompt].forEach((outbound) => {
        expect.soft(outbound).not.toContain("Cases_Alice");
        expect.soft(outbound).not.toContain("Q3");
      });
      expect(hosted.prepared.localMessages[1]?.content).toBe(ambiguous);
    });
  },
);

it("keeps stored model text ahead of recognizable legacy display text", async () => {
  await activateDashboardRenameLocale("en");
  const result = {
    content: [
      {
        type: "text" as const,
        text: dashboardEditCopy({
          kind: "rename",
          title: TITLE,
          outcome: "unchanged",
        }),
      },
    ],
    metadata: HostedAnswerText.toMetadata("Stored model-safe confirmation."),
  };
  const hosted = await _hostedConsumers(result);
  expect(hosted.prepared.apiMessages[1]?.content).toBe(
    "Stored model-safe confirmation.",
  );
  expect(hosted.excerpt).toContain("Stored model-safe confirmation.");
  expect(hosted.posted).not.toContain("Cases_Alice");
});

it("leaves a non-rename assistant sentence with a quoted value unchanged", async () => {
  await activateDashboardRenameLocale("en");
  const text = 'The value "Q3" appeared in the query.';
  const result = { content: [{ type: "text" as const, text }] };
  const hosted = await _hostedConsumers(result);
  const cold = await readColdDashboardRenameReply(result);
  expect(hosted.prepared.apiMessages[1]?.content).toBe(text);
  expect(hosted.excerpt).toContain(text);
  expect(cold.prompt).toContain(text);
});
