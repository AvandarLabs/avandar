import type { PageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
import type { WidgetHostRegistry } from "@/views/DataPageView/widgets/createWidgetHostRegistry/createWidgetHostRegistry";

/** What the editor's node views share with the rest of the page. */
export type DataPageNodeViewContext = {
  widgetHosts: WidgetHostRegistry;
  interactions: PageInteractions;
};
