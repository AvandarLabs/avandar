import { AvaModelSchema } from "@models/zod/index.ts";
import { POST } from "@sbfn/_shared/MiniServer/MiniServer.ts";
import { emitChatTurnAnalytics } from "@sbfn/chat/PostChatMessages/analytics/emitChatTurnAnalytics/emitChatTurnAnalytics.ts";
import { verifyChatConsentAcks } from "@sbfn/chat/PostChatMessages/consent/verifyChatConsentAcks.ts";
import { getLastUserPromptFromMessages } from "@sbfn/chat/PostChatMessages/prompt/getLastUserPromptFromMessages.ts";
import { runChatTurn } from "@sbfn/chat/PostChatMessages/runChatTurn/runChatTurn.ts";
import { fetchWorkspaceSchema } from "@sbfn/chat/PostChatMessages/schema/fetchWorkspaceSchema.ts";
import { z } from "zod";
import {
  DashboardInventorySchema,
  isDashboardInventoryValidForQuestion,
} from "$/agent/dashboardBlocks/DashboardInventory.ts";
import { getAppURL } from "$/env/getAppURL.ts";
import { ChatModelOption } from "$/models/chat/ChatModelOption/ChatModelOption.ts";
import { AvaHTTPError } from "$/utils/http/AvaHTTPError.ts";

const openRouterApiKey = Deno.env.get("OPEN_ROUTER_API_KEY");
if (!openRouterApiKey) {
  throw new Error("OPEN_ROUTER_API_KEY environment variable is not set");
}

const openRouterReferer = getAppURL();

type RunTurnOptions = Parameters<typeof runChatTurn>[0] & {
  supabaseAdminClient: Parameters<
    typeof emitChatTurnAnalytics
  >[0]["supabaseAdminClient"];
  workspaceId: string;
  userId: string;
};

async function _runTurnWithAnalytics(
  options: RunTurnOptions,
): Promise<Awaited<ReturnType<typeof runChatTurn>>["result"]> {
  const { supabaseAdminClient, workspaceId, userId } = options;
  const turnStartedAt = performance.now();
  let turn: Awaited<ReturnType<typeof runChatTurn>>;
  try {
    turn = await runChatTurn(options);
  } catch (error) {
    await emitChatTurnAnalytics({
      supabaseAdminClient,
      workspaceId,
      userId,
      pageApp: options.context.app,
      outcome: {
        kind: "failed",
        modelId: options.model,
        latencyMs: performance.now() - turnStartedAt,
        error,
      },
    });
    throw error;
  }

  await emitChatTurnAnalytics({
    supabaseAdminClient,
    workspaceId,
    userId,
    pageApp: options.context.app,
    outcome: {
      kind: "completed",
      modelId: options.model,
      latencyMs: performance.now() - turnStartedAt,
      attemptCount: turn.attemptCount,
      promptChars: turn.lastUserPrompt.length,
      schemaDatasetCount: options.schema.datasets.length,
      assistantText: turn.result.assistantText,
      parsed: turn.parsed,
    },
  });
  return turn.result;
}

/** Post chat messages available to post chat messages callers. */
export const PostChatMessages = POST({
  path: "/:workspaceId/messages",
  schema: {
    workspaceId: z.uuid(),
  },
})
  .bodySchema({
    messages: AvaModelSchema({
      type: "ChatClientMessage",
      props: {
        role: z.enum(["user", "assistant", "system"]),
        content: z.string(),
      },
    }).array(),
    context: AvaModelSchema({
      type: "ChatPageContext",
      props: {
        app: z.enum([
          "data-explorer",
          "data-sources",
          "dashboards",
          "case-manager",
          "other",
        ]),
        openDatasetId: z.string().optional(),
        lastSql: z.string().optional(),
        lastResultColumns: z
          .array(z.object({ name: z.string(), dataType: z.string() }))
          .readonly()
          .optional(),
        lastError: z.string().optional(),
        dashboardId: z.string().optional(),
        dashboardInventory: DashboardInventorySchema.optional(),
      },
    }),
    // Accepted so older clients that still send a picked model keep working,
    // and ignored: Avandar chooses the model for every chat turn.
    model: z.string().optional(),
    consentAcks: z
      .array(
        z.object({
          ackToken: z.string(),
          scope: z.union([
            z.object({
              kind: z.literal("message_index"),
              index: z.number().int().nonnegative(),
            }),
            z.object({
              kind: z.literal("values"),
              sourceColumn: z.string().optional(),
            }),
          ]),
        }),
      )
      .optional(),
    retryContext: z
      .object({
        priorAssistantText: z.string().max(2000).optional(),
        priorGeneratedSql: z.string().max(8000).optional(),
        priorClarificationQuestion: z.string().max(400).optional(),
        priorDashboardBlockKind: z.string().max(40).optional(),
        priorDashboardAction: z.string().max(80).optional(),
      })
      .optional(),
  })
  .action(
    async ({ pathParams, body, supabaseClient, supabaseAdminClient, user }) => {
      const { workspaceId } = pathParams;
      const { messages, context, consentAcks, retryContext } = body;
      const model = ChatModelOption.Catalog.defaultId;

      if (context.dashboardInventory) {
        const lastUserPrompt = getLastUserPromptFromMessages(messages);
        if (
          !isDashboardInventoryValidForQuestion({
            inventory: context.dashboardInventory,
            question: lastUserPrompt,
          })
        ) {
          throw AvaHTTPError.fromString({
            status: 400,
            message: "Invalid dashboardInventory offsets for current prompt.",
          });
        }
      }

      await verifyChatConsentAcks({
        consentAcks,
        messages,
        workspaceId,
        userId: user.id,
      });

      const schema = await fetchWorkspaceSchema({
        supabaseClient,
        workspaceId,
      });

      return _runTurnWithAnalytics({
        supabaseAdminClient,
        workspaceId,
        userId: user.id,
        messages,
        context,
        model,
        retryContext,
        schema,
        apiKey: openRouterApiKey,
        referer: openRouterReferer,
      });
    },
  );
