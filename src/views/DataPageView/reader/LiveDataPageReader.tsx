import { useLiveGadgetDataSource } from "@/views/DataPageView/gadgets/data/useLiveGadgetDataSource";
import { DataPageReader } from "./DataPageReader/DataPageReader";
import { useFilterChoices } from "./useFilterChoices/useFilterChoices";
import type { ComponentProps, ReactNode } from "react";

type Props = Pick<
  ComponentProps<typeof DataPageReader>,
  "document" | "tileId" | "notice"
>;

/** Reads a saved draft with live workspace data and local filter choices. */
export function LiveDataPageReader({
  document,
  tileId,
  notice,
}: Readonly<Props>): ReactNode {
  const data = useLiveGadgetDataSource();
  const { choices, setChoices } = useFilterChoices(document);
  return (
    <DataPageReader
      document={document}
      tileId={tileId}
      notice={notice}
      data={data}
      mode="read"
      choices={choices}
      onChoicesChange={setChoices}
    />
  );
}
