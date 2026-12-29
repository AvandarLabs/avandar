import type { APITypeDef } from "@sbfn/_shared/MiniServer/api.types.ts";

/** Public type for healthz API. */
export type HealthzAPI = APITypeDef<
  "healthz",
  ["/"],
  {
    "/": {
      GET: {
        returnType: {
          status: "ok";
          buildId: string;
        };
      };
    };
  }
>;
