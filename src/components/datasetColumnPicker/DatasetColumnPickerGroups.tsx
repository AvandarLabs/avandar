import { SegmentedControl } from "@avandar/ui";
import { Divider, Flex, ScrollArea, Stack, Title } from "@mantine/core";
import { Fragment } from "react";
import type { DatasetId } from "$/models/datasets/Dataset/Dataset.types";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetColumnItemGroup } from "@/components/datasetColumnPicker/useDatasetColumnPicker";
import type { SegmentedControlProps } from "@avandar/ui";
import type { ReactNode, RefObject } from "react";

type Props = {
  datasetColumnItems: readonly DatasetColumnItemGroup[];
  controlledValue: DatasetColumn.Id;
  onChange: (value: DatasetColumn.Id) => void;
  scrollViewportRef: RefObject<HTMLDivElement | null>;
  datasetHeadingRefs: RefObject<Record<DatasetId, HTMLHeadingElement>>;
  onScrollPositionChange: () => void;
  segmentedControlProps?: Omit<SegmentedControlProps<DatasetColumn.Id>, "data">;
};

/** Scrollable list of dataset column groups rendered as vertical controls. */
export function DatasetColumnPickerGroups(props: Readonly<Props>): ReactNode {
  return (
    <ScrollArea
      viewportRef={props.scrollViewportRef}
      h={300}
      pr="xs"
      overscrollBehavior="contain"
      onScrollPositionChange={props.onScrollPositionChange}
    >
      <Stack>
        {props.datasetColumnItems.map(({ dataset, items }, idx) => {
          return (
            <Fragment key={dataset.id}>
              <Flex direction="column" bg="neutral.0">
                <Title
                  order={6}
                  ta="center"
                  py="xxs"
                  ref={(node) => {
                    if (node) {
                      props.datasetHeadingRefs.current[dataset.id] = node;
                    }
                  }}
                >
                  {dataset.name}
                </Title>
                <Divider />
                <SegmentedControl
                  orientation="vertical"
                  data={items}
                  bg="neutral.0"
                  value={props.controlledValue}
                  onChange={props.onChange}
                  fullWidth
                  {...props.segmentedControlProps}
                />
              </Flex>
              {idx < props.datasetColumnItems.length - 1 ? <Divider /> : null}
            </Fragment>
          );
        })}
      </Stack>
    </ScrollArea>
  );
}
