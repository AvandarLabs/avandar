import { Combobox, ScrollArea } from "@mantine/core";
import { ValueOption } from "./ValueOption";
import type { ReactNode } from "react";

/** The values of a filter, each with whether it is chosen. */
export function ValueOptions({
  label,
  values,
  chosen,
  isMulti,
}: Readonly<{
  label: string;
  values: readonly string[];
  chosen: readonly string[];
  isMulti: boolean;
}>): ReactNode {
  return (
    <ScrollArea.Autosize mah={240} type="auto">
      <Combobox.Options
        aria-label={label}
        aria-multiselectable={isMulti || undefined}
      >
        {values.map((value) => {
          return (
            <ValueOption
              key={value}
              value={value}
              isChosen={chosen.includes(value)}
              isMulti={isMulti}
            />
          );
        })}
      </Combobox.Options>
    </ScrollArea.Autosize>
  );
}
