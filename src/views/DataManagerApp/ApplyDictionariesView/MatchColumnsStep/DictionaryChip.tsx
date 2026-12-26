import { useLingui } from "@lingui/react/macro";
import { Pill } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  name: string;
  onRemove: () => void;
};

/** One dictionary in use, with a button to stop using it. */
export function DictionaryChip(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { name } = props;
  return (
    <Pill
      size="md"
      withRemoveButton
      onRemove={props.onRemove}
      // Pill hides its remove button from assistive tech and the tab order,
      // since inside an input Backspace removes a pill. Here the button is
      // the only way to stop using a dictionary.
      removeButtonProps={{
        "aria-label": t`Stop using ${name}`,
        "aria-hidden": false,
        tabIndex: 0,
      }}
    >
      {name}
    </Pill>
  );
}
