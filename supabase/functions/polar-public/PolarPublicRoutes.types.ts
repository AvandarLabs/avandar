import type { APITypeDef } from "@sbfn/_shared/MiniServer/api.types.ts";

/** Result returned by webhook success. */
export type WebhookSuccessResponse = {
  success: true;
  message: string;
};

/** Result returned by webhook failure. */
export type WebhookFailureResponse = {
  success: false;
  message: string;
};

/** Result returned by webhook. */
export type WebhookResponse = WebhookSuccessResponse | WebhookFailureResponse;

/** Public type for polar public API. */
export type PolarPublicAPI = APITypeDef<
  "polar-public",
  ["/webhook"],
  {
    "/webhook": {
      POST: {
        body: {
          type: string;
          timestamp: string;
          data: Record<string, unknown>;
        };
        returnType: WebhookSuccessResponse | WebhookFailureResponse;
      };
    };
  }
>;
