import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { waitForPlatform } from "$/platform/waitForPlatform/waitForPlatform";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { AppUpdateWait } from "@/lib/offline/AppUpdateWait/AppUpdateWait";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";

/** Changes a page's list type when its saved snapshot is not in transition. */
export async function changeDataPageType(
  options: Readonly<{ dataPageId: DataPage.Id; pageType: DataPageType }>,
): Promise<{ status: "changed" } | { status: "publishing" }> {
  const { dataPageId, pageType } = options;
  if ((await waitForPlatform()) === "desktop") {
    await DataPageClient.update({ id: dataPageId, data: { pageType } });
    return { status: "changed" };
  }

  try {
    // Updating this row's timestamp would stop an active publish from finishing.
    const { data } = await AvaSupabase.db()
      .from("data_pages")
      .update({ page_type: pageType })
      .eq("id", dataPageId)
      .is("snapshot_transition_kind", null)
      .select("id")
      .throwOnError();
    if (data.length > 0) {
      return { status: "changed" };
    }
  } catch (error) {
    AppUpdateWait.reportError(error);
    throw error;
  }

  const page = await DataPageClient.getById({ id: dataPageId });
  if (page?.snapshotTransitionKind === undefined) {
    throw new Error("The type of this page was not changed");
  }
  return { status: "publishing" };
}
