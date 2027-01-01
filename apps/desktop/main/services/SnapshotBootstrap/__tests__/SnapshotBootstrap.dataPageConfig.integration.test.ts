/*
 * Round trips Supabase page configs and draft originals through the snapshot
 * writer and SQLite so JSON scalar values retain their types.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DataPageParsers } from "$/models/DataPage/DataPageParsers";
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
  page_type: "article",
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

const ORIGINAL_CONFIG_CASES: Array<[string, Json]> = [
  ["numeric-looking string", "001"],
  ["true", true],
  ["false", false],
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
        page_type text not null default 'dashboard',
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

  it.each(ORIGINAL_CONFIG_CASES)(
    "keeps a draft's original config (%s) intact through a snapshot",
    async (_label, originalConfig) => {
      db.run(`
        create table data_pages__drafts (
          data_page_id text primary key,
          document jsonb not null,
          revision integer not null,
          original_config jsonb
        );
      `);
      const { rest } = makeRest({
        data_pages__drafts: [
          {
            data_page_id: WEB_ROW.id,
            document: { title: "Meals" },
            revision: 1,
            original_config: originalConfig,
          },
        ],
      });

      await SnapshotBootstrap.bootstrapSnapshotIfNeeded({
        db,
        rest,
        accessToken: "token-a",
        accountId: "account-a",
        tables: ["data_pages__drafts"],
      });

      const desktopRow = db
        .query<{ original_config: string | number | null }, []>(
          "select original_config from data_pages__drafts;",
        )
        .get();
      if (originalConfig === null) {
        expect(desktopRow?.original_config).toBeNull();
      } else {
        expect(JSON.parse(String(desktopRow?.original_config))).toEqual(
          originalConfig,
        );
      }
    },
  );

  it("leaves another table's config text and boolean fields unchanged", async () => {
    db.run(`
      create table notes (
        id text primary key,
        config text not null,
        original_config text not null,
        enabled integer not null
      );
    `);
    const { rest } = makeRest({
      notes: [
        {
          id: "note-a",
          config: "{}",
          original_config: "001",
          enabled: true,
        },
      ],
    });

    await SnapshotBootstrap.bootstrapSnapshotIfNeeded({
      db,
      rest,
      accessToken: "token",
      tables: ["notes"],
    });

    expect(db.query("select * from notes;").all()).toEqual([
      { id: "note-a", config: "{}", original_config: "001", enabled: 1 },
    ]);
  });
});
