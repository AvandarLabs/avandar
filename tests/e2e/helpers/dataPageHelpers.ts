import { seedDataPage } from "./seedDataPage";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Seeds a page and its initial draft before a browser opens it. */
export async function seedDataPageWithDraft(
  options: Readonly<{
    admin: SupabaseClient;
    workspaceId: string;
    ownerEmail: string;
    document: DataPageDocument.T;
  }>,
): Promise<string> {
  const { admin, workspaceId, ownerEmail, document } = options;
  const dataPageId = await seedDataPage({
    admin,
    workspaceId,
    ownerEmail,
    name: document.header.title,
  });
  const { error } = await admin
    .from("data_pages__drafts")
    .insert({ data_page_id: dataPageId, document, revision: 1 });
  if (error) {
    await admin.from("data_pages").delete().eq("id", dataPageId);
    throw new Error(`Draft seed failed: ${error.message}`);
  }
  return dataPageId;
}

/** Reads the saved draft as the persistence oracle. */
export async function readDraft(
  options: Readonly<{ admin: SupabaseClient; dataPageId: string }>,
): Promise<DataPageDocument.T> {
  const { data, error } = await options.admin
    .from("data_pages__drafts")
    .select("document")
    .eq("data_page_id", options.dataPageId)
    .single();
  if (error) {
    throw new Error(`Draft read failed: ${error.message}`);
  }
  return data.document as DataPageDocument.T;
}
