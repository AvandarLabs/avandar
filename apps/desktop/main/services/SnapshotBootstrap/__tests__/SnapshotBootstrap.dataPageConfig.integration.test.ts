/*
 * Round trips Supabase page configs through the snapshot writer, SQLite, and
 * the page parser so JSON scalar values keep the same shape as web reads.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DataPageParsers } from "$/models/DataPage/DataPageParsers.ts";
import { openSqliteDatabase } from "../../SqliteService/Sqlite";
import { SnapshotBootstrap } from "../SnapshotBootstrap";
import { makeRest } from "./SnapshotBootstrap.fixtures";
import type { Json } from "$/types/database.types.ts";
import type { AvaSqliteDatabase } from "../../SqliteService/Sqlite";

const WEB_ROW = {
  id: "11111111-1111-4111-8111-111111111111",
  workspace_id: "22222222-2222-4222-8222-222222222222",
  owner_id: "33333333-3333-4333-8333-333333333333",
  owner_profile_id: "44444444-4444-4444-8444-444444444444",
  name: "{}",
  description: "true",
  slug: null,
  visibility: "draft",
  is_public: false,
  is_restricted: true,
  created_at: "2026-12-26T10:00:00+00:00",
  updated_at: "2026-12-26T10:00:00+00:00",
  snapshot_revision: null,
  snapshot_transition_kind: null,
  snapshot_transition_prior_revision: null,
  snapshot_transition_prior_visibility: null,
  snapshot_transition_revision: null,
  snapshot_transition_target_visibility: null,
} as const;

const CONFIG_CASES: Array<[string, Json]> = [
  ["JSON-looking object string", "{}"],
  ["JSON-looking scalar string", "true"],
  ["plain string", "Meals"],
  ["object", { layout: "grid", widgets: [1, 2] }],
  ["array", [1, "Meals"]],
  ["true", true],
  ["false", false],
  ["number", 42],
  ["null", null],
];

describe("page config snapshot round trips", () => {
  let dir = "";
  let db: AvaSqliteDatabase;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "ava-page-config-test-"));
    db = openSqliteDatabase(join(dir, "pages.sqlite"));
    db.run(`
      create table data_pages (
        id text primary key,
        workspace_id text not null,
        owner_id text not null,
        owner_profile_id text not null,
        name text not null,
        description text,
        slug text,
        visibility text not null,
        is_public integer not null,
        is_restricted integer not null,
        config jsonb not null,
        created_at text not null,
        updated_at text not null,
        snapshot_revision text,
        snapshot_transition_kind text,
        snapshot_transition_prior_revision text,
        snapshot_transition_prior_visibility text,
        snapshot_transition_revision text,
        snapshot_transition_target_visibility text
      );
    `);
  });

  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it.each(CONFIG_CASES)(
    "reads config (%s) as the same page as the web row",
    async (_label, config) => {
      const webRow = { ...WEB_ROW, config };
      const { rest } = makeRest({ data_pages: [webRow] });

      await SnapshotBootstrap.bootstrapSnapshotIfNeeded({
        db,
        rest,
        accessToken: "token",
        tables: ["data_pages"],
      });

      const desktopRow = db.query("select * from data_pages;").get();
      expect(
        DataPageParsers.fromDBReadToModelRead(desktopRow as never),
      ).toEqual(DataPageParsers.fromDBReadToModelRead(webRow));
    },
  );

  it("leaves another table's config text and boolean fields unchanged", async () => {
    db.run(`
      create table notes (
        id text primary key,
        config text not null,
        enabled integer not null
      );
    `);
    const { rest } = makeRest({
      notes: [{ id: "note-a", config: "{}", enabled: true }],
    });

    await SnapshotBootstrap.bootstrapSnapshotIfNeeded({
      db,
      rest,
      accessToken: "token",
      tables: ["notes"],
    });

    expect(db.query("select * from notes;").all()).toEqual([
      { id: "note-a", config: "{}", enabled: 1 },
    ]);
  });
});
