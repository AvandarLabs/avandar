/** Shared fixtures and server factory for `registerPipelineRoutes` tests. */

import { registerPipelineRoutes } from "@pipeline-server/routes/pipeline-name/registerPipelineRoutes";
import Fastify from "fastify";
import type { EtlPipelineRunId, EtlRunReport } from "@avandar/etl";
import type { FastifyInstance } from "fastify";

/** Example successful ETL run report returned by stubbed `run` calls. */
export const REPORT: EtlRunReport = {
  pipelineRunId: "00000000-0000-4000-8000-000000000001" as EtlPipelineRunId,
  mode: "full",
  crawls: [],
  startedAt: new Date("2026-10-22T10:00:00.000Z"),
  finishedAt: new Date("2026-10-22T10:00:02.000Z"),
  setupMs: 0,
};

/** Test pipeline server bearer secret. */
export const SECRET = "test-secret";

/** Authorization header matching `SECRET`. */
export const AUTH_HEADER = `Bearer ${SECRET}`;

/** Test Supabase target sent in pipeline run headers. */
export const SUPABASE_TARGET = {
  /**
   * URL used by the pipeline-name/__tests__/registerPipelineRoutes.fixtures
   * test assertions.
   */
  url: "https://abcd.supabase.co",
  /**
   * Service role key used by the
   * pipeline-name/__tests__/registerPipelineRoutes.fixtures test assertions.
   */
  serviceRoleKey: "service-role-key",
};

/** What a caller sends with every run: the server secret and its target. */
export const RUN_HEADERS = {
  /**
   * Authorization used by the
   * pipeline-name/__tests__/registerPipelineRoutes.fixtures test assertions.
   */
  authorization: AUTH_HEADER,
  /**
   * X ava supabase URL used by the
   * pipeline-name/__tests__/registerPipelineRoutes.fixtures test assertions.
   */
  "x-ava-supabase-url": SUPABASE_TARGET.url,
  /**
   * X ava supabase service role key used by the
   * pipeline-name/__tests__/registerPipelineRoutes.fixtures test assertions.
   */
  "x-ava-supabase-service-role-key": SUPABASE_TARGET.serviceRoleKey,
};

/** Creates a Fastify test instance with pipeline routes registered. */
export async function createPipelineRoutesServer(): Promise<FastifyInstance> {
  const server: FastifyInstance = Fastify({ logger: false });
  await server.register(registerPipelineRoutes);
  return server;
}
