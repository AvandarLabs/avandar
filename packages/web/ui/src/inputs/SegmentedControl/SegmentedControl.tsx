import { SegmentedControl as MantineSegmentedControl } from "@mantine/core";
import type {
  SegmentedControlItem as MantineSegmentedControlItem,
  SegmentedControlProps as MantineSegmentedControlProps,
} from "@mantine/core";

/** Public type for segmented control item. */
export type SegmentedControlItem<T extends NonNullable<string>> = {
  value: T;
  label: React.ReactNode;
  disabled?: boolean;
};

/** Inputs accepted by props. */
type Props<T extends NonNullable<string>> = Omit<
  MantineSegmentedControlProps,
  "value" | "defaultValue" | "onChange" | "data"
> & {
  /** Controlled component value */
  value?: T;

  /** Uncontrolled component default value */
  defaultValue?: T;

  /** Called when value changes */
  onChange?: (value: T) => void;

  data: ReadonlyArray<T | SegmentedControlItem<T>>;
};

/** Renders segmented control. */
export function SegmentedControl<T extends NonNullable<string>>(
  props: Props<T>,
): JSX.Element {
  const { data, ...restOfProps } = props;

  return (
    <MantineSegmentedControl
      {...(restOfProps as Omit<MantineSegmentedControlProps, "data">)}
      // Handle `data` separately to coerce the type
      data={data as unknown as Array<string | MantineSegmentedControlItem>}
    />
  );
}

export type { Props as SegmentedControlProps };
