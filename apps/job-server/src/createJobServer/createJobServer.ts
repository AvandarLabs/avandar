import { createHash, timingSafeEqual } from "node:crypto";
import { describeErrorForLog } from "@job-server/logging/describeErrorForLog";
import Fastify from "fastify";
import {
  serializerCompiler,
  validatorCompiler,
} from "fastify-type-provider-zod";
import { z } from "zod";
import type {
  FastifyError,
  FastifyInstance,
  FastifyLoggerOptions,
  FastifyReply,
  FastifyRequest,
} from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";

type SerializedLogError = ReturnType<
  NonNullable<NonNullable<FastifyLoggerOptions["serializers"]>["err"]>
>;

function _digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

function _buildLoggerOptions(
  options: Readonly<{
    isLoggingEnabled: boolean;
    logDestination?: FastifyLoggerOptions["stream"];
  }>,
): false | (FastifyLoggerOptions & { redact: string[] }) {
  if (!options.isLoggingEnabled) {
    return false;
  }
  return {
    redact: ["req.headers.authorization"],
    serializers: {
      req: (request) => {
        return { method: request.method };
      },
      res: (reply) => {
        return { statusCode: reply.statusCode };
      },
      err: (error) => {
        // Fastify's logger types require `type`, `message`, and `stack` on
        // the `err` serializer return type, while this server intentionally
        // emits only safe error names and codes.
        return describeErrorForLog(error) as SerializedLogError;
      },
    },
    ...(options.logDestination === undefined
      ? {}
      : { stream: options.logDestination }),
  };
}

function _getErrorStatusCode(error: unknown): number {
  if (
    error instanceof Error &&
    "statusCode" in error &&
    typeof error.statusCode === "number" &&
    Number.isInteger(error.statusCode) &&
    error.statusCode >= 400 &&
    error.statusCode < 600
  ) {
    return error.statusCode;
  }
  return 500;
}

function _onFrameworkError(
  error: FastifyError,
  request: FastifyRequest,
  reply: FastifyReply,
): void {
  const statusCode = _getErrorStatusCode(error);
  request.log.error(
    { ...describeErrorForLog(error), statusCode },
    "Framework request handling failed.",
  );
  const errorMessage =
    statusCode >= 500 ? "Internal server error." : "Bad request.";
  reply.status(statusCode).send({ error: errorMessage });
}

function _registerErrorHandlers(app: FastifyInstance): void {
  app.setNotFoundHandler(async (_request, reply) => {
    app.log.warn({ route: "not_found", statusCode: 404 }, "Route not found.");
    return await reply.status(404).send({ error: "Not found." });
  });

  app.setErrorHandler(async (error, _request, reply) => {
    const statusCode = _getErrorStatusCode(error);
    app.log.error(
      { ...describeErrorForLog(error), statusCode },
      "Request handling failed.",
    );
    const errorMessage =
      statusCode >= 500 ? "Internal server error." : "Bad request.";
    return await reply.status(statusCode).send({ error: errorMessage });
  });
}

function _registerWakeRoute(
  options: Readonly<{
    app: FastifyInstance;
    jobServerSecret: string;
    onWake: () => boolean | void;
  }>,
): void {
  options.app.withTypeProvider<ZodTypeProvider>().post(
    "/wake",
    {
      schema: {
        response: {
          202: z.object({ status: z.literal("accepted") }),
          401: z.object({ error: z.string() }),
          503: z.object({ error: z.string() }),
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
      if (options.onWake() === false) {
        return await reply
          .status(503)
          .send({ error: "Server is shutting down." });
      }
      return await reply.status(202).send({ status: "accepted" });
    },
  );
}

/**
 * Creates the job server's HTTP app: `GET /healthz` for Fly's health checks,
 * and `POST /wake`, which requires the shared secret, starts the work loop,
 * and answers at once (or 503 when `onWake` reports shutdown has begun).
 *
 * Use it to serve the job server's HTTP endpoints, or in tests through
 * `app.inject` with logging disabled or redirected to a capture destination.
 */
export function createJobServer(
  options: Readonly<{
    /** The bearer token `POST /wake` requires. */
    jobServerSecret: string;
    /** False in tests unless verifying production log redaction. */
    isLoggingEnabled: boolean;
    /**
     * Called once for every accepted wake. Return false while shutting down.
     */
    onWake: () => boolean | void;
    /** Optional Pino stream destination, for example a test log sink. */
    logDestination?: FastifyLoggerOptions["stream"];
  }>,
): FastifyInstance {
  const app = Fastify({
    disableRequestLogging: true,
    logger: _buildLoggerOptions({
      isLoggingEnabled: options.isLoggingEnabled,
      logDestination: options.logDestination,
    }),
    frameworkErrors: _onFrameworkError,
  });
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  _registerErrorHandlers(app);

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
