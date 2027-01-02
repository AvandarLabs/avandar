import { useLiveGadgetDataSource } from "@/views/DataPageView/gadgets/data/useLiveGadgetDataSource";
import { DataPageReader } from "./DataPageReader";
import { useFilterChoices } from "./useFilterChoices/useFilterChoices";
import type { ComponentProps, ReactNode } from "react";

type Props = Pick<
  ComponentProps<typeof DataPageReader>,
  "document" | "tileId" | "notice"
>;

/** Reads a saved draft with live workspace data and local filter choices. */
export function LiveDataPageReader(props: Readonly<Props>): ReactNode {
  const data = useLiveGadgetDataSource();
  const { choices, setChoices } = useFilterChoices(props.document);
  return (
    <DataPageReader
      {...props}
      data={data}
      mode="read"
      choices={choices}
      onChoicesChange={setChoices}
    />
  );
}
