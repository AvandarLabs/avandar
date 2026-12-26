import type { WidgetHostRegistry } from "@/views/DataPageView/widgets/WidgetHostRegistry/WidgetHostRegistry";

/** What the editor's node views share with the rest of the page. */
export type DataPageNodeViewContext = { widgetHosts: WidgetHostRegistry };
