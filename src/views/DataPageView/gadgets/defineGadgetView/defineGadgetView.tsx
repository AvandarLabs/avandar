import type { Json } from "$/types/database.types";
import type {
  AnyGadgetView,
  GadgetView,
} from "@/views/DataPageView/gadgets/GadgetView.types";

/** Makes a typed gadget view available to the common frame and add menu. */
export function defineGadgetView<Settings>(
  view: Readonly<GadgetView<Settings>>,
): AnyGadgetView {
  const { Widget, Setup, Settings: Form, defaultSettings, ...metadata } = view;
  return {
    ...metadata,
    defaultSettings: defaultSettings as Json,
    drawing: {
      type: "data",
      renderSetup: Setup
        ? ({ settings, onChange, onAdded }) => {
            return (
              <Setup
                settings={settings as Settings}
                onChange={(updatedSettings) => {
                  return onChange(updatedSettings as Json);
                }}
                onAdded={onAdded}
              />
            );
          }
        : undefined,
      renderWidget: (props) => {
        return (
          <Widget {...props} settings={props.block.settings as Settings} />
        );
      },
      renderSettings: ({ settings, onChange }) => {
        return (
          <Form
            settings={settings as Settings}
            onChange={(nextSettings) => {
              return onChange(nextSettings as Json);
            }}
          />
        );
      },
    },
  };
}
