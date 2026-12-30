import { prop } from "@avandar/utils";
import { CURRENT_SCHEMA_VERSION } from "@/views/DashboardApp/AvaPage/migrations/config";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";

/** Builds heading data for `dashboardEditDelivery.integration.test`. */
export function makeDeliveryHeading(options: {
  id: string;
  text: string;
}): AvaPageData["content"][number] {
  return {
    type: "HeadingBlock",
    props: { id: options.id, text: options.text, level: 2, align: "left" },
  };
}

/**
 * Builds dashboard page data for the edit delivery integration tests to
 * register as the active editor draft. Defaults to the title "Original" and
 * a single heading block.
 */
export function makeDeliveryPage(options?: {
  title?: string;
  content?: AvaPageData["content"];
}): AvaPageData {
  return {
    root: {
      props: {
        title: options?.title ?? "Original",
        subtitle: "",
        author: "",
        publishedAt: "",
        horizontalPadding: "md",
        verticalPadding: "md",
        containerMaxWidth: { unit: "%", value: 100 },
        theme: "default",
        typography: "system",
        isAuthorHidden: true,
        isPublishedAtHidden: true,
        isSubtitleHidden: true,
        isTitleHidden: false,
        schemaVersion: CURRENT_SCHEMA_VERSION,
      },
    },
    content: options?.content ?? [
      makeDeliveryHeading({ id: "original", text: "One" }),
    ],
  };
}

/** Reads content IDs for `dashboardEditDelivery.integration.test`. */
export function deliveryContentIds(data: AvaPageData | undefined): string[] {
  return (data?.content ?? []).map(prop("props.id"));
}
