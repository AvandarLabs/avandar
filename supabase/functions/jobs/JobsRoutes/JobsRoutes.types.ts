import type { APITypeDef } from "@sbfn/_shared/MiniServer/api.types.ts";

/**
 * Public API contract for the `jobs` edge function. Used by `JobsRoutes` to
 * type-check handlers and by `FullAPI` for `APIClient` callers.
 */
export type JobsAPI = APITypeDef<
  "jobs",
  ["/wake"],
  {
    "/wake": {
      POST: {
        /** Raw HTTP response from the edge handler. */
        returnType: Response;
        /** 204 with no body once the job server accepted the wake. */
        clientReturnType: null;
      };
    };
  }
>;
