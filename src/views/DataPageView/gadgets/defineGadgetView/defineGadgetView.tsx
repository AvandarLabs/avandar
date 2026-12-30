import type { AnyGadgetView, GadgetView } from "@/views/DataPageView/gadgets/GadgetView.types";
import type { Json } from "$/types/database.types";

/** Makes a typed gadget view available to the common frame and add menu. */
export function defineGadgetView<Settings>(view: Readonly<GadgetView<Settings>>): AnyGadgetView {
  const { Widget, Settings: SettingsForm, defaultSettings, ...metadata } = view;
  return {
    ...metadata,
    defaultSettings: defaultSettings as Json,
    drawing: {
      type: "data",
      renderWidget: (props) => <Widget {...props} settings={props.block.settings as Settings} />,
      renderSettings: ({ settings, onChange }) => (
        <SettingsForm settings={settings as Settings} onChange={(next) => onChange(next as Json)} />
      ),
    },
  };
}
