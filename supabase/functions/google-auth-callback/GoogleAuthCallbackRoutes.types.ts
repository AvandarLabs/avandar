import type { APITypeDef } from "@sbfn/_shared/MiniServer/api.types.ts";

/** Public type for google auth callback API. */
export type GoogleAuthCallbackAPI = APITypeDef<
  "google-auth-callback",
  ["/"],
  {
    "/": {
      GET: {
        queryParams: {
          state: string;
          code: string;
        };
        returnType: void;
      };
    };
  }
>;
