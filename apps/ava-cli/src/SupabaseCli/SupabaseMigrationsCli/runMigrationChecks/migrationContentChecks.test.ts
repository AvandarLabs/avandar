import { checkStorageConventions } from "@ava-cli/SupabaseCli/SupabaseMigrationsCli/runMigrationChecks/migrationContentChecks";
import { describe, expect, it } from "vitest";
import type { MigrationsSnapshot } from "@ava-cli/SupabaseCli/SupabaseMigrationsCli/runMigrationChecks/runMigrationChecks.types";

function makeSnapshot(
  overrides: Partial<MigrationsSnapshot> = {},
): MigrationsSnapshot {
  return {
    baseBranch: "origin/develop",
    currentBranch: "feat/thing",
    workingTreeMigrations: [],
    baseBranchMigrations: [],
    modifiedExistingMigrations: [],
    newMigrationContents: {},
    configToml: "",
    now: new Date("2026-08-14T12:00:00Z"),
    ...overrides,
  };
}

describe("checkStorageConventions", () => {
  it("fails a migration that touches storage without the _STORAGE- marker", () => {
    const check = checkStorageConventions(
      makeSnapshot({
        workingTreeMigrations: ["20260814114046_add_bucket.sql"],
        newMigrationContents: {
          "20260814114046_add_bucket.sql":
            'create policy "p" on storage.objects for select using (true);',
        },
      }),
    );
    expect(check.status).toBe("fail");
    expect(check.details.join("\n")).toContain("_STORAGE-");
  });

  it("passes a public-schema migration that only mentions storage in a comment", () => {
    // A migration is a storage migration because of what it EXECUTES, not
    // what it talks about. Marking this one would be actively wrong: the
    // marker puts a file in `sql_paths`, where it is replayed against an
    // already-migrated database, so a `public` function would be
    // redefined out of order.
    //
    // Regression test. Scanning raw file contents flagged a migration
    // whose comment cited `storage.foldername(name)[2]` while explaining
    // a `public` function it was changing.
    const check = checkStorageConventions(
      makeSnapshot({
        workingTreeMigrations: ["20260817181537_widen_object_name.sql"],
        newMigrationContents: {
          "20260817181537_widen_object_name.sql": [
            "-- Enforced at the policy level by the separate",
            "-- `storage.foldername(name)[2] = 'datasets'` check.",
            "create or replace function public.util__thing () returns uuid",
            "language sql immutable as $$ select null::uuid; $$;",
          ].join("\n"),
        },
      }),
    );
    expect(check.status).toBe("pass");
  });

  describe("function bodies", () => {
    const countFiles = [
      "create function public.count_files () returns bigint",
      "language plpgsql as $f$ begin",
      "  return (select count(*) from storage.objects);",
      "end; $f$;",
    ].join("\n");
    const policy = 'create policy "p" on storage.objects using (true);';
    const doBlock = "do $$ begin delete from storage.objects; end; $$;";
    const dollarFunction =
      "create function public.one () returns int language sql as $$ select 1 $$;";
    const indentedProcedure = [
      "  CREATE OR REPLACE PROCEDURE public.count_files_now ()",
      "  LANGUAGE plpgsql AS $p$ begin",
      "    perform count(*) from storage.objects;",
      "  end; $p$;",
    ].join("\n");

    it.each([
      ["passes", "only creates a function reading storage", [countFiles]],
      ["fails", "has the function, then a policy", [countFiles, policy]],
      ["fails", "has a policy, then the function", [policy, countFiles]],
      ["fails", "has the function, then a do block", [countFiles, doBlock]],
      [
        "fails",
        "has a comment saying recreate function, then a do block",
        ["-- Recreate function count_files", doBlock],
      ],
      [
        "fails",
        "has a block comment saying create function, then a do block",
        ["/* create function below */", doBlock],
      ],
      [
        "fails",
        "has a comment with $$, then a policy, then a $$ function",
        ["-- create function uses $$ quotes", policy, dollarFunction],
      ],
      [
        "passes",
        "only creates an indented procedure reading storage",
        [indentedProcedure],
      ],
    ])("%s an unmarked migration that %s", (verb, _name, statements) => {
      const check = checkStorageConventions(
        makeSnapshot({
          newMigrationContents: { "1_count.sql": statements.join("\n") },
        }),
      );
      expect(check.status).toBe(verb === "passes" ? "pass" : "fail");
    });
  });

  it("fails a marked migration missing from the seed sql_paths", () => {
    const check = checkStorageConventions(
      makeSnapshot({
        workingTreeMigrations: ["20260814114046_STORAGE-add-bucket.sql"],
        newMigrationContents: {
          "20260814114046_STORAGE-add-bucket.sql":
            'create policy "p" on storage.objects for select using (true);',
        },
        configToml: "[db.seed]\nsql_paths = []",
      }),
    );
    expect(check.status).toBe("fail");
    expect(check.details.join("\n")).toContain("sql_paths");
  });

  it("passes a marked migration that is registered, storage-only, and idempotent", () => {
    const filename = "20260814114046_STORAGE-add-bucket.sql";
    const check = checkStorageConventions(
      makeSnapshot({
        workingTreeMigrations: [filename],
        newMigrationContents: {
          [filename]: [
            "insert into storage.buckets (id, name) values ('b', 'b') on conflict (id) do nothing;",
            'drop policy if exists "p" on storage.objects;',
            'create policy "p" on storage.objects for select using (true);',
          ].join("\n"),
        },
        configToml: `[db.seed]\nsql_paths = ["./migrations/${filename}"]`,
      }),
    );

    expect(check.status).toBe("pass");
  });

  it("fails a marked migration that also touches a non-storage table", () => {
    const filename = "20260814114046_STORAGE-add-bucket.sql";
    const check = checkStorageConventions(
      makeSnapshot({
        workingTreeMigrations: [filename],
        newMigrationContents: {
          [filename]: [
            'drop policy if exists "p" on storage.objects;',
            'create policy "p" on storage.objects for select using (true);',
            "alter table public.datasets add column extra text;",
          ].join("\n"),
        },
        configToml: `[db.seed]\nsql_paths = ["./migrations/${filename}"]`,
      }),
    );
    expect(check.status).toBe("fail");
    expect(check.details.join("\n")).toContain("non-storage statement");
  });

  it("fails a create policy with no matching drop, which breaks the seed replay", () => {
    const filename = "20260814114046_STORAGE-add-bucket.sql";
    const check = checkStorageConventions(
      makeSnapshot({
        workingTreeMigrations: [filename],
        newMigrationContents: {
          [filename]:
            'create policy "p" on storage.objects for select using (true);',
        },
        configToml: `[db.seed]\nsql_paths = ["./migrations/${filename}"]`,
      }),
    );
    expect(check.status).toBe("fail");
    expect(check.details.join("\n")).toContain("42710");
  });

  it("fails a bucket insert with no on conflict clause", () => {
    const filename = "20260814114046_STORAGE-add-bucket.sql";
    const check = checkStorageConventions(
      makeSnapshot({
        workingTreeMigrations: [filename],
        newMigrationContents: {
          [filename]:
            "insert into storage.buckets (id, name) values ('b', 'b');",
        },
        configToml: `[db.seed]\nsql_paths = ["./migrations/${filename}"]`,
      }),
    );
    expect(check.status).toBe("fail");
    expect(check.details.join("\n")).toContain("on conflict");
  });
});
