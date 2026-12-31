import { IconTestPipe } from "@tabler/icons-react";
import { SampleGadget } from "@/views/DataPageView/gadgets/SampleGadget/SampleGadget";
import type { AnyGadgetView } from "@/views/DataPageView/gadgets/GadgetView.types";

/** A gadget without data, for trying and testing the editor. */
export const SampleGadgetView: AnyGadgetView = {
  kind: "sample",
  // Not translated, because only development builds have it.
  label: { id: "Sample" },
  icon: IconTestPipe,
  defaultSettings: {},
  defaultHeight: 200,
  minHeight: 80,
  canAdd: false,
  drawing: { type: "plain", Body: SampleGadget },
};
