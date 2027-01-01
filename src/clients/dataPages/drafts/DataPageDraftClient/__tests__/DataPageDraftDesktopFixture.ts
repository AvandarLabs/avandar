import { DatabaseSync } from "node:sqlite";
import { onTestFinished, vi } from "vitest";
import {
  createTestClient,
  DATA_PAGE_ID,
  makeSession,
  PROFILE_ID,
  USER_ID,
  WORKSPACE_ID,
} from "./DataPageDraftClientTestFixtures";
import type { DataPageDraftClientDependencies } from "../DataPageDraftClient.types";
import type { SQLInputValue } from "node:sqlite";

type DesktopDraftFixture = {
  db: DatabaseSync;
  harness: ReturnType<typeof createTestClient>;
  transaction: ReturnType<
    typeof vi.fn<DataPageDraftClientDependencies["transaction"]>
  >;
  query: ReturnType<
    typeof vi.fn<DataPageDraftClientDependencies["sqliteTransport"]["query"]>
  >;
  handoffTransaction: ReturnType<
    typeof vi.fn<DataPageDraftClientDependencies["handoffTransaction"]>
  >;
  getCurrentSession: ReturnType<
    typeof vi.fn<DataPageDraftClientDependencies["getCurrentSession"]>
  >;
  waitForPlatform: ReturnType<
    typeof vi.fn<DataPageDraftClientDependencies["waitForPlatform"]>
  >;
  accountState: { sessionUserId: string };
};

type DesktopDraftMocks = Omit<
  DesktopDraftFixture,
  "db" | "harness" | "accountState"
>;

function _createDesktopDraftDatabase(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    create table user_profiles (id text primary key, workspace_id text, user_id text);
    create table _data_page_drafts_owner (singleton integer primary key check (singleton = 1), account_id text not null);
    create table _data_pages_local (data_page_id text primary key, account_id text not null);
    create table data_pages (
      id text primary key, workspace_id text not null, owner_id text not null,
      owner_profile_id text not null, name text not null, config text not null default '{}',
      visibility text not null default 'draft', snapshot_transition_kind text,
      page_type text not null default 'dashboard',
      created_at text not null default current_timestamp, updated_at text not null default current_timestamp,
      is_public integer generated always as (visibility = 'public') virtual
    );
    create table data_pages__drafts (
      data_page_id text primary key references data_pages(id) on delete cascade,
      document text not null check (json_type(document) = 'object'), revision integer not null,
      original_config text, updated_at text not null, updated_by text
    );
  `);
  db.prepare("insert into _data_page_drafts_owner values (1, ?)").run(USER_ID);
  db.prepare("insert into user_profiles values (?, ?, ?)").run(
    PROFILE_ID,
    WORKSPACE_ID,
    USER_ID,
  );
  db.prepare(
    "insert into data_pages (id, workspace_id, owner_id, owner_profile_id, name, updated_at) values (?, ?, ?, ?, ?, ?)",
  ).run(
    DATA_PAGE_ID,
    WORKSPACE_ID,
    USER_ID,
    PROFILE_ID,
    "Stored title",
    "2026-01-01",
  );
  return db;
}

function _createTransactionMock(
  db: DatabaseSync,
): DesktopDraftMocks["transaction"] {
  return vi.fn<DataPageDraftClientDependencies["transaction"]>(
    async ({ statements }) => {
      db.exec("begin");
      try {
        const results = statements.map(({ sql, params }) => {
          return {
            changes: Number(
              db.prepare(sql).run(...(params as SQLInputValue[])).changes,
            ),
          };
        });
        db.exec("commit");
        return { results };
      } catch (error) {
        db.exec("rollback");
        throw error;
      }
    },
  );
}

function _createDesktopDraftMocks({
  db,
  accountState,
}: {
  db: DatabaseSync;
  accountState: DesktopDraftFixture["accountState"];
}): DesktopDraftMocks {
  const transaction = _createTransactionMock(db);
  const query = vi.fn<
    DataPageDraftClientDependencies["sqliteTransport"]["query"]
  >(async ({ sql, params }) => {
    return {
      rows: db.prepare(sql).all(...(params as SQLInputValue[])),
    };
  });
  const handoffTransaction = vi.fn<
    DataPageDraftClientDependencies["handoffTransaction"]
  >((request) => {
    void transaction(request).catch(() => {});
    return true;
  });
  const getCurrentSession = vi.fn<
    DataPageDraftClientDependencies["getCurrentSession"]
  >(async () => {
    const session = makeSession();
    return {
      ...session,
      user: { ...session.user, id: accountState.sessionUserId },
    };
  });
  const waitForPlatform = vi.fn<
    DataPageDraftClientDependencies["waitForPlatform"]
  >(async () => {
    return "desktop";
  });
  return {
    transaction,
    query,
    handoffTransaction,
    getCurrentSession,
    waitForPlatform,
  };
}

/**
 * Builds an isolated in-memory SQLite database and auth fixtures for the
 * current test, and closes the database when that test finishes.
 */
export function getDesktopDraftFixture(): DesktopDraftFixture {
  const db = _createDesktopDraftDatabase();
  onTestFinished(() => {
    db.close();
  });
  const accountState = { sessionUserId: USER_ID };
  const mocks = _createDesktopDraftMocks({ db, accountState });
  const harness = createTestClient({
    waitForPlatform: mocks.waitForPlatform,
    isDesktop: () => {
      return true;
    },
    transaction: mocks.transaction,
    handoffTransaction: mocks.handoffTransaction,
    getCurrentSession: mocks.getCurrentSession,
    sqliteTransport: {
      query: mocks.query,
      run: vi.fn(),
    },
  });
  return { ...mocks, db, harness, accountState };
}
