import { createHash, timingSafeEqual } from "node:crypto";
import Fastify from "fastify";
import {
  serializerCompiler,
  validatorCompiler,
} from "fastify-type-provider-zod";
import { z } from "zod";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";

function _digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

function _registerWakeRoute(
  options: Readonly<{
    app: FastifyInstance;
    jobServerSecret: string;
    onWake: () => void;
  }>,
): void {
  options.app.withTypeProvider<ZodTypeProvider>().post(
    "/wake",
    {
      schema: {
        response: {
          202: z.object({ status: z.literal("accepted") }),
          401: z.object({ error: z.string() }),
        },
      },
      onRequest: async (request, reply) => {
        // Compare fixed-length digests so wrong headers take the same time.
        const isAuthorized = timingSafeEqual(
          _digest(request.headers.authorization ?? ""),
          _digest(`Bearer ${options.jobServerSecret}`),
        );
        if (!isAuthorized) {
          return await reply.status(401).send({ error: "Unauthorized." });
        }
        return undefined;
      },
    },
    async (_request, reply) => {
      options.onWake();
      reply.status(202);
      return { status: "accepted" as const };
    },
  );
}

/**
 * Creates the job server's HTTP app: `GET /healthz` for Fly's health checks,
 * and `POST /wake`, which requires the shared secret, starts the work loop,
 * and answers at once.
 *
 * Use it to serve the job server's HTTP endpoints, or in tests through
 * `app.inject` with logging disabled.
 */
export function createJobServer(
  options: Readonly<{
    /** The bearer token `POST /wake` requires. */
    jobServerSecret: string;
    /** False in tests. Logs never include the authorization header. */
    isLoggingEnabled: boolean;
    /** Called once for every accepted wake. Must return at once. */
    onWake: () => void;
  }>,
): FastifyInstance {
  const app = Fastify({
    logger: options.isLoggingEnabled
      ? { redact: ["req.headers.authorization"] }
      : false,
  });
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  app
    .withTypeProvider<ZodTypeProvider>()
    .get(
      "/healthz",
      { schema: { response: { 200: z.object({ status: z.literal("ok") }) } } },
      async () => {
        return { status: "ok" as const };
      },
    );

  _registerWakeRoute({
    app,
    jobServerSecret: options.jobServerSecret,
    onWake: options.onWake,
  });

  return app;
}
