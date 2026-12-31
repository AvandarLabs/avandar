import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group, Stack, Text } from "@mantine/core";
import { IconArrowLeft } from "@tabler/icons-react";
import { useState } from "react";
import { match, P } from "ts-pattern";
import { FilterSettings } from "@/views/DataPageView/page/filters/FilterSettings/FilterSettings";
import { DateRangeEditor } from "./DateRangeEditor";
import { TextEditor } from "./TextEditor";
import { ValueListEditor } from "./ValueListEditor";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterTest } from "$/models/DataPage/filters/AppliedFilter.types";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { ReactNode } from "react";

type Props = {
  filter: DataPageDocument.Filter;
  test: FilterTest | undefined;
  data: GadgetDataSource;
  onChoose: (test: FilterTest | undefined) => void;
  /** Author only. */
  editing?: {
    onChange: (filter: DataPageDocument.Filter) => void;
    onRemove: () => void;
  };
  /** Closes the popover, when one choice is all there is to make. */
  onDone: () => void;
};

/** The control that suits the kind of filter. */
function _FilterEditor({
  filter,
  test,
  data,
  onChoose,
  onDone,
}: Readonly<Omit<Props, "editing">>): ReactNode {
  return match(filter)
    .with({ mode: P.union("select_single", "select_multi") }, (select) => {
      return (
        <ValueListEditor
          filter={select}
          test={test}
          data={data}
          onChoose={(next) => {
            onChoose(next);
            if (select.mode === "select_single") {
              onDone();
            }
          }}
        />
      );
    })
    .with({ mode: "contains" }, () => {
      return <TextEditor test={test} onChoose={onChoose} />;
    })
    .with({ mode: "date_range" }, () => {
      return <DateRangeEditor test={test} onChoose={onChoose} />;
    })
    .exhaustive();
}

/** What a filter's chip opens: its choices and, for the author, its settings. */
export function FilterPopover({
  editing,
  ...editorProps
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const [isInSettings, setIsInSettings] = useState(false);

  if (editing && isInSettings) {
    return (
      <Stack gap="sm">
        <Button
          variant="subtle"
          color="neutral"
          size="compact-sm"
          w="fit-content"
          data-autofocus
          leftSection={<IconArrowLeft size={14} aria-hidden />}
          onClick={() => {
            setIsInSettings(false);
          }}
        >
          {t`Back`}
        </Button>
        <FilterSettings filter={editorProps.filter} {...editing} />
      </Stack>
    );
  }
  return (
    <Stack gap="sm">
      <_FilterEditor {...editorProps} />
      {editing ? (
        <Group gap="xs" justify="space-between">
          <Text size="xs" c="neutral.7">
            <Trans>Readers start with what you choose here.</Trans>
          </Text>
          <Button
            variant="subtle"
            color="neutral"
            size="compact-sm"
            onClick={() => {
              setIsInSettings(true);
            }}
          >
            {t`Filter settings`}
          </Button>
        </Group>
      ) : null}
    </Stack>
  );
}
