import { propEq } from "@avandar/utils";
import { RecordHeadings } from "./RecordHeadings";
import { RetainedRecord } from "./RetainedRecord";
import type { InstallState } from "./getInstallStateFromFrame";
import type { Input } from "./PluginCapabilityInstall.schema";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string; state: InstallState };

/** The rows in their own order, with the field's name over its column. */
export function RetainedRecordStrip({
  input,
  accent,
  state,
}: Readonly<Props>): ReactNode {
  const { records, categories, showRecordIds } = input;
  return (
    <g>
      <RecordHeadings input={input} />
      {records.map(({ id, categoryId }, index) => {
        return (
          <RetainedRecord
            key={id}
            {...{ id, index, categories, accent }}
            categoryIndex={categories.findIndex(propEq("id", categoryId))}
            isIdShown={showRecordIds}
            isRead={index < state.numRead}
            isReading={index === state.readingIndex}
          />
        );
      })}
    </g>
  );
}
