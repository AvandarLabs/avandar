import { useLingui } from "@lingui/react/macro";
import { SegmentedControl } from "@mantine/core";
import { QUERY_EDITOR_MODES } from "@/views/DataExplorerApp/DataExplorerDrawer/QueryTabPanel";
import type { QueryEditorMode } from "@/views/DataExplorerApp/DataExplorerDrawer/QueryTabPanel";
import type { ReactNode } from "react";

type Props = {
  value: QueryEditorMode;
  onChange: (mode: QueryEditorMode) => void;
};

/** Manual/SQL segmented switcher shown on the drawer rail for the Query tab. */
export function DrawerQueryModeControl({ value, onChange }: Props): ReactNode {
  const { t } = useLingui();
  return (
    <SegmentedControl
      size="xs"
      aria-label={t`Query editor mode`}
      value={value}
      onChange={(nextMode) => {
        // Mantine hands back a bare string, so narrow it against the same
        // list that produced the options.
        const mode = QUERY_EDITOR_MODES.find((candidate) => {
          return candidate === nextMode;
        });
        if (mode !== undefined) {
          onChange(mode);
        }
      }}
      data={[
        { value: "manual", label: t`Manual` },
        { value: "sql", label: "SQL" },
      ]}
    />
  );
}
