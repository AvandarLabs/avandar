import { useLingui } from "@lingui/react/macro";
import { Switch } from "@mantine/core";
import css from "./PageSetupTitleSwitch.module.css";
import type { ReactNode } from "react";

/** Shows the option to restore the page title. */
export function PageSetupTitleSwitch({
  checked,
  onTitle,
}: {
  checked: boolean;
  onTitle: (isOn: boolean, wasFocused: boolean) => void;
}): ReactNode {
  const { t } = useLingui();
  return (
    <Switch
      className={css.pageSetupTitleSwitch}
      color="neutral.6"
      label={t`Title`}
      checked={checked}
      onChange={(event) => {
        return onTitle(
          event.currentTarget.checked,
          document.activeElement === event.currentTarget,
        );
      }}
    />
  );
}
