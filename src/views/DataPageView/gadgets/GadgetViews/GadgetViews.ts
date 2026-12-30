import { ChartGadgetView } from "@/views/DataPageView/gadgets/ChartGadget/ChartGadgetView";
import { MapGadgetView } from "@/views/DataPageView/gadgets/MapGadget/MapGadgetView";
import { NumberGadgetView } from "@/views/DataPageView/gadgets/NumberGadget/NumberGadgetView";
import { SampleGadgetView } from "@/views/DataPageView/gadgets/SampleGadget/SampleGadgetView";
import type { AnyGadgetView } from "@/views/DataPageView/gadgets/GadgetView.types";

const ALL_VIEWS: readonly AnyGadgetView[] = import.meta.env.DEV
  ? [ChartGadgetView, NumberGadgetView, MapGadgetView, SampleGadgetView]
  : [ChartGadgetView, NumberGadgetView, MapGadgetView];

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
