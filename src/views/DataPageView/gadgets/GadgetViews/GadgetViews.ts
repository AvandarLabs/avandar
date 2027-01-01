import { ChartGadgetView } from "@/views/DataPageView/gadgets/ChartGadget/ChartGadgetView";
import { MapGadgetView } from "@/views/DataPageView/gadgets/MapGadget/MapGadgetView";
import { NumberGadgetView } from "@/views/DataPageView/gadgets/NumberGadget/NumberGadgetView";
import { SampleGadgetView } from "@/views/DataPageView/gadgets/SampleGadget/SampleGadgetView";
import { EmbedGadgetView } from "../EmbedGadget/EmbedGadgetView";
import { StaticTableGadgetView } from "../StaticTableGadget/StaticTableGadgetView";
import type { AnyGadgetView } from "@/views/DataPageView/gadgets/GadgetView.types";

const PRODUCTION_VIEWS: readonly AnyGadgetView[] = [
  EmbedGadgetView,
  StaticTableGadgetView,
  ChartGadgetView,
  NumberGadgetView,
  MapGadgetView,
];
const ALL_VIEWS: readonly AnyGadgetView[] = import.meta.env.DEV
  ? [...PRODUCTION_VIEWS, SampleGadgetView]
  : PRODUCTION_VIEWS;

/** Every kind of gadget this version of the app can draw. */
export const GadgetViews = {
  /** Every kind, in the order the add menu offers them. */
  all: ALL_VIEWS,

  /** One kind, or undefined when this version does not know it. */
  get: (kind: string): AnyGadgetView | undefined => {
    return ALL_VIEWS.find((view) => {
      return view.kind === kind;
    });
  },
};
