import { Trans } from "@lingui/react/macro";
import { Button, Group, Stack, Text } from "@mantine/core";
import { useState } from "react";
import { FilterEditor } from "./FilterEditor";
import { FilterSettingsView } from "./FilterSettingsView";
import { focusOnMount } from "./focusOnMount";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterEditorProps } from "./FilterEditor";
import type { ReactNode } from "react";

type Props = FilterEditorProps & {
  /** Author only. */
  editing?: {
    onChange: (filter: DataPageDocument.Filter) => void;
    onRemove: () => void;
  };
};

/** Opens a filter's choices and gives the author access to its settings. */
export function FilterPopover({
  editing,
  ...editorProps
}: Readonly<Props>): ReactNode {
  const [view, setView] = useState<"editor" | "settings" | "returned">(
    "editor",
  );

  if (editing && view === "settings") {
    return (
      <FilterSettingsView
        filter={editorProps.filter}
        {...editing}
        onBack={() => {
          setView("returned");
        }}
      />
    );
  }
  return (
    <Stack gap="sm">
      <FilterEditor {...editorProps} />
      {editing ? (
        <Group gap="xs" justify="space-between">
          <Text size="xs" c="neutral.7">
            <Trans>Readers start with what you choose here.</Trans>
          </Text>
          <Button
            ref={view === "returned" ? focusOnMount : undefined}
            variant="subtle"
            color="neutral"
            size="compact-sm"
            onClick={() => {
              setView("settings");
            }}
          >
            <Trans>Filter settings</Trans>
          </Button>
        </Group>
      ) : null}
    </Stack>
  );
}
