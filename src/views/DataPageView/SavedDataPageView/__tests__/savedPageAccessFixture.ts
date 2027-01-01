import { DatabaseSync } from "node:sqlite";
import { QueryClient } from "@tanstack/react-query";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import {
  createTestClient,
  makeSession,
  DATA_PAGE_ID,
  WORKSPACE_ID,
  USER_ID,
} from "@/clients/dataPages/drafts/DataPageDraftClient/__tests__/DataPageDraftClientTestFixtures";
import { mocks, Route } from "./savedPageOpeningFixture";
import type { User } from "$/models/User/User";
import type { AuthChangeEvent } from "@supabase/supabase-js";
import type { SQLInputValue } from "node:sqlite";
/** Creates the SQLite draft client for an access probe. */
export function makeLocalDraftClient(
  db: DatabaseSync,
): ReturnType<typeof createTestClient>["client"] {
  return createTestClient({
    isDesktop: () => {
      return true;
    },
    waitForPlatform: async () => {
      return "desktop";
    },
    getCurrentSession: async () => {
      return {
        ...makeSession(),
        user: { ...makeSession().user, id: mocks.accountId },
      };
    },
    sqliteTransport: {
      query: async ({ sql, params }) => {
        return {
          rows: db.prepare(sql).all(...(params as SQLInputValue[])),
        };
      },
      run: async () => {
        return { changes: 0, lastInsertRowid: 0 };
      },
    },
    transaction: async ({ statements }) => {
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
  }).client;
}

/** Opens an in-memory mirror owned by the test author. */
export function makeLocalDraftDatabase(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    create table user_profiles (id text primary key, workspace_id text, user_id text);
    create table _data_page_drafts_owner (singleton integer primary key, account_id text not null);
    create table _data_pages_local (data_page_id text primary key, account_id text not null);
    create table data_pages (
      id text primary key, workspace_id text, owner_id text, owner_profile_id text,
      name text, config text, created_at text, updated_at text,
      page_type text not null default 'dashboard'
    );
    create table data_pages__drafts (
      data_page_id text primary key, document text, revision integer,
      original_config text, updated_at text, updated_by text
    );
  `);
  db.prepare("insert into user_profiles values ('profile', ?, ?)").run(
    WORKSPACE_ID,
    USER_ID,
  );
  db.prepare("insert into _data_page_drafts_owner values (1, ?)").run(USER_ID);
  return db;
}

/** Invokes the real editor route's permission check. */
export async function checkSavedPageAccess(
  routeAccountId: string | undefined,
): Promise<void> {
  const beforeLoad = Route.options.beforeLoad;
  if (beforeLoad === undefined) {
    throw new Error("The editor route must define beforeLoad");
  }
  await beforeLoad(
    createPartialDoubleForTest({
      params: { dataPageId: DATA_PAGE_ID, workspaceSlug: "acme" },
      context: {
        queryClient: new QueryClient(),
        user:
          routeAccountId === undefined
            ? undefined
            : createPartialDoubleForTest<User.T>({ id: routeAccountId }),
      },
    }),
  );
}

/** Emits an authentication event during an in-flight permission check. */
export function emitSavedPageAuth(
  options: Readonly<{ event: AuthChangeEvent; accountId: string | undefined }>,
): void {
  const { event, accountId } = options;
  mocks.accountId = accountId ?? "";
  const session =
    accountId === undefined
      ? null
      : {
          ...makeSession(),
          user: {
            ...makeSession().user,
            id: accountId,
            email: "test@example.test",
          },
        };
  mocks.authListeners.forEach((listener) => {
    listener(event, session);
  });
}
