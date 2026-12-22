import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";

type ContentItem = AvaPageData["content"][number];

/** Builds heading data for `dashboardEditDelivery.integration.test`. */
export function makeDeliveryHeading(options: {
  id: string;
  text: string;
}): ContentItem {
  return {
    type: "HeadingBlock",
    props: { id: options.id, text: options.text, level: 2, align: "left" },
  };
}

/** Reads content IDs for `dashboardEditDelivery.integration.test`. */
export function deliveryContentIds(data: AvaPageData | undefined): string[] {
  return (data?.content ?? []).map((item) => {
    return item.props.id;
  });
}
