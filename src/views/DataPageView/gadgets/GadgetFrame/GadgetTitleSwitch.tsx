import { useLingui } from "@lingui/react/macro";
import { Switch } from "@mantine/core";
import type { GadgetFrameProps } from "./GadgetFrame.types";
import type { ReactNode } from "react";

/** Toggles whether the author shows the gadget's title. */
export function GadgetTitleSwitch({
  block,
  onChange,
}: Pick<GadgetFrameProps, "block" | "onChange">): ReactNode {
  const { t } = useLingui();
  return (
    <Switch
      color="neutral.6"
      label={t`Show title`}
      checked={!block.hideName}
      onChange={(event) => {
        return onChange?.({
          hideName: event.currentTarget.checked ? undefined : true,
        });
      }}
    />
  );
}
