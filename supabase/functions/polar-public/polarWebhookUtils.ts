import { PolarClient } from "@sbfn/_shared/PolarClient/PolarClient.ts";
import { prettifyError } from "zod";
import type {
  WebhookFailureResponse,
  WebhookSuccessResponse,
} from "@sbfn/polar-public/PolarPublicRoutes.types.ts";
import type { ZodError } from "zod";

/** Max free plan seats available to polar public callers. */
export const MAX_FREE_PLAN_SEATS = 2;
/** Max free plan datasets available to polar public callers. */
export const MAX_FREE_PLAN_DATASETS = 5;
/** Max free plan dashboards available to polar public callers. */
export const MAX_FREE_PLAN_DASHBOARDS = 5;
/** Max free plan shareable dashboards available to polar public callers. */
export const MAX_FREE_PLAN_SHAREABLE_DASHBOARDS = 1;
/** Base basic plan datasets available to polar public callers. */
export const BASE_BASIC_PLAN_DATASETS = 10;
/** Base premium plan datasets available to polar public callers. */
export const BASE_PREMIUM_PLAN_DATASETS = 100;

/**
 * Validates that a subscription is a real one and not spoofed.
 * Since the polar webhooks are public endpoings, we need to validate that the
 * subscription coming in is real. We do that by looking up the subscription
 * in the Polar API. If we can find it, then it's safe to write this to the
 * Avandar database.
 *
 * @param subscriptionId The ID of the subscription to validate
 * @returns True if the subscription exists in Polar, false otherwise
 */
export async function validatePolarSubscription(
  subscriptionId: string,
): Promise<boolean> {
  const subscription = await PolarClient.getSubscription({
    subscriptionId,
  });
  return !!subscription;
}

/** Webhook failure response available to polar public callers. */
export function webhookFailureResponse(
  message: string,
): WebhookFailureResponse {
  console.log(message);
  return { success: false, message };
}

/** Webhook success response available to polar public callers. */
export function webhookSuccessResponse(
  eventType: string,
): WebhookSuccessResponse {
  return {
    success: true,
    message: `Webhook processed successfully: ${eventType}`,
  };
}

/** Parses event data failure response. */
export function parseEventDataFailureResponse(options: {
  eventType: string;
  zodError: ZodError;
}): WebhookFailureResponse {
  const errorMessage = `Unable to parse webhook event '${options.eventType}':\n${prettifyError(options.zodError)}`;
  return webhookFailureResponse(errorMessage);
}
