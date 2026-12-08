import type { APITypeDef } from "@sbfn/_shared/MiniServer/api.types.ts";
import type { DBGoogleToken } from "@sbfn/_shared/types/models.types.ts";

/** Public type for google auth API. */
export type GoogleAuthAPI = APITypeDef<
  "google-auth",
  ["/auth-url", "/tokens"],
  {
    "/auth-url": {
      GET: {
        queryParams: {
          redirectURL: string;
        };
        returnType: {
          authorizeURL: string;
        };
      };
    };

    "/tokens": {
      GET: {
        returnType: {
          tokens: DBGoogleToken[];
        };
      };
    };
  }
>;
