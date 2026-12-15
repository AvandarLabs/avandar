import { defineRoutes, POST } from "@sbfn/_shared/MiniServer/MiniServer.ts";
import { onCheckoutCreatedEvent } from "@sbfn/polar-public/onCheckoutCreatedEvent.ts";
import { onSubscriptionCreatedEvent } from "@sbfn/polar-public/onSubscriptionCreatedEvent.ts";
import { onSubscriptionUpdatedEvent } from "@sbfn/polar-public/onSubscriptionUpdatedEvent.ts";
import { PolarEventDataSchemas } from "@sbfn/polar-public/PolarEventDataSchemas.ts";
import {
  parseEventDataFailureResponse,
  webhookFailureResponse,
} from "@sbfn/polar-public/polarWebhookUtils.ts";
import { match } from "ts-pattern";
import { any, iso, object, record, string } from "zod";
import type { PolarWebhookHandlerOptions } from "@sbfn/polar-public/PolarEventDataSchemas.ts";
import type {
  PolarPublicAPI,
  WebhookResponse,
} from "@sbfn/polar-public/PolarPublicRoutes.types.ts";
import type { infer as zInfer, ZodType } from "zod";

const MinimalPolarWebhookEventSchema = object({
  type: string(),
  timestamp: iso.datetime(),
  data: record(string(), any()),
});

type MinimalPolarWebhookEvent = zInfer<typeof MinimalPolarWebhookEventSchema>;

type PolarAdminClient =
  PolarWebhookHandlerOptions<object>["supabaseAdminClient"];

type RunParsedPolarEventOptions<TData extends object> = {
  schema: ZodType<TData>;
  event: MinimalPolarWebhookEvent;
  supabaseAdminClient: PolarAdminClient;
  run: (
    handlerOptions: PolarWebhookHandlerOptions<TData>,
  ) => Promise<WebhookResponse> | WebhookResponse;
};

async function _runParsedPolarEvent<TData extends object>(
  options: Readonly<RunParsedPolarEventOptions<TData>>,
): Promise<WebhookResponse> {
  const parsed = options.schema.safeParse(options.event.data);
  if (!parsed.success) {
    return parseEventDataFailureResponse({
      eventType: options.event.type,
      zodError: parsed.error,
    });
  }
  return await options.run({
    polarEvent: { ...options.event, data: parsed.data },
    supabaseAdminClient: options.supabaseAdminClient,
  });
}

/**
 * This is the route handler for all Polar endpoints that must be publicly
 * accessible (e.g. webhook events). All actions in this
 * function must have JWT verification disabled.
 */
export const PolarPublicRoutes = defineRoutes<PolarPublicAPI>("polar-public", {
  /** Handles all Polar webhook events. */
  "/webhook": {
    POST: POST("/webhook")
      .disableJWTVerification()
      .bodySchema(MinimalPolarWebhookEventSchema)
      .action(async ({ body: polarWebhookPayload, supabaseAdminClient }) => {
        console.log(`Received polar event '${polarWebhookPayload.type}'`);

        return await match(polarWebhookPayload)
          .with({ type: "checkout.created" }, async (event) => {
            return await _runParsedPolarEvent({
              schema: PolarEventDataSchemas.CheckoutCreated,
              event,
              supabaseAdminClient,
              run: onCheckoutCreatedEvent,
            });
          })
          .with({ type: "subscription.created" }, async (event) => {
            return await _runParsedPolarEvent({
              schema: PolarEventDataSchemas.SubscriptionCreated,
              event,
              supabaseAdminClient,
              run: onSubscriptionCreatedEvent,
            });
          })
          .with({ type: "subscription.updated" }, async (event) => {
            return await _runParsedPolarEvent({
              schema: PolarEventDataSchemas.SubscriptionUpdated,
              event,
              supabaseAdminClient,
              run: onSubscriptionUpdatedEvent,
            });
          })
          .otherwise(() => {
            const errorMessage = `Unknown webhook event type: '${polarWebhookPayload.type}'`;
            return webhookFailureResponse(errorMessage);
          });
      }),
  },
});
