import { Trans } from "@lingui/react/macro";
import { Button, Group, Stack, Text } from "@mantine/core";
import { IconArrowLeft } from "@tabler/icons-react";
import { useState } from "react";
import { FilterSettings } from "@/views/DataPageView/page/filters/FilterSettings/FilterSettings";
import { FilterEditor } from "./FilterEditor";
import type { FilterEditorProps } from "./FilterEditor";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ReactNode } from "react";

type Props = FilterEditorProps & {
  /** Author only. */
  editing?: {
    onChange: (filter: DataPageDocument.Filter) => void;
    onRemove: () => void;
  };
};

/** For a button that takes the place of the one a person just pressed. */
function _focusOnMount(element: HTMLElement | null): void {
  element?.focus();
}

/** What a filter's chip opens: its choices and, for the author, its settings. */
export function FilterPopover({
  editing,
  ...editorProps
}: Readonly<Props>): ReactNode {
  const [view, setView] = useState<"editor" | "settings" | "returned">(
    "editor",
  );

  if (editing && view === "settings") {
    return (
      <Stack gap="sm">
        <Button
          variant="subtle"
          color="neutral"
          size="compact-sm"
          w="fit-content"
          ref={_focusOnMount}
          leftSection={<IconArrowLeft size={14} aria-hidden />}
          onClick={() => {
            setView("returned");
          }}
        >
          <Trans>Back</Trans>
        </Button>
        <FilterSettings filter={editorProps.filter} {...editing} />
      </Stack>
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
            ref={view === "returned" ? _focusOnMount : undefined}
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
