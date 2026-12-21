import { defineRoutes, POST } from "@sbfn/_shared/MiniServer/MiniServer.ts";
import { wakeJobServer } from "@sbfn/jobs/wakeJobServer/wakeJobServer.ts";
import type { JobsAPI } from "@sbfn/jobs/JobsRoutes/JobsRoutes.types.ts";

/**
 * Routes for background jobs, mounted by `MiniServer`. Signed-in only:
 * MiniServer verifies the caller's JWT before the action runs.
 */
export const JobsRoutes = defineRoutes<JobsAPI>("jobs", {
  "/wake": {
    POST: POST("/wake").action(async () => {
      return await wakeJobServer({
        getEnv: (name) => {
          return Deno.env.get(name);
        },
        fetchImpl: fetch,
      });
    }),
  },
});
