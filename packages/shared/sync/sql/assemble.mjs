import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Packages the generic invoker SQL and metadata declarations for installation.
 */
export function assembleKit(root) {
  const contract = JSON.parse(
    readFileSync(new URL("./contract.json", import.meta.url), "utf8"),
  );
  if (contract.receiptCaller !== "public.sync_apply(jsonb)") {
    throw new Error("The receipt caller must match the declared RPC schema");
  }
  const declarations = contract.declarations.map((name) =>
    readFileSync(resolve(root, "supabase", "schemas", name), "utf8"),
  );
  return [
    "create schema if not exists private;",
    "grant usage on schema private to authenticated;",
    ...declarations,
    // A host can have broader defaults than the declarations' own project.
    // Reset only the new relations, leaving its defaults and other ACLs alone.
    `revoke all privileges on table private.sync_state, private.sync_receipts,
      private.sync_last_writers, public.sync_replaced_versions
      from public, anon, authenticated, service_role;
    grant select on private.sync_state, public.sync_replaced_versions to authenticated;
    grant update(reviewed_at) on public.sync_replaced_versions to authenticated;
    grant select, insert, update, delete on public.sync_replaced_versions to service_role;`,
  ].join("\n\n");
}
