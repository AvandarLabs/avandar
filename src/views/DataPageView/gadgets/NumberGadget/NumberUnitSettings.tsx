import { useLingui } from "@lingui/react/macro";
import { SegmentedControl, TextInput } from "@mantine/core";
import type { NumberGadgetSettings as Settings } from "$/models/DataPage/gadgets/NumberGadgetDescriptor/NumberGadgetDescriptor";
import type { ReactNode } from "react";

/** Edits the unit shown beside the number in NumberGadgetSettings. */
export function NumberUnitSettings({
  settings,
  onChange,
}: Readonly<{
  settings: Settings;
  onChange: (settings: Settings) => void;
}>): ReactNode {
  const { t } = useLingui();
  return (
    <>
      <TextInput
        label={t`Unit`}
        value={settings.unit ?? ""}
        onChange={(event) => {
          return onChange({ ...settings, unit: event.currentTarget.value });
        }}
      />
      <SegmentedControl
        aria-label={t`Unit position`}
        value={settings.unitPosition ?? "after"}
        data={[
          { value: "before", label: t`Before` },
          { value: "after", label: t`After` },
        ]}
        onChange={(value) => {
          return onChange({
            ...settings,
            unitPosition: value === "before" ? "before" : "after",
          });
        }}
      />
    </>
  );
}
