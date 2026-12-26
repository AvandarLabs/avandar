import { useLingui } from "@lingui/react/macro";
import { Select, Stack } from "@mantine/core";
import { ConvertDetails } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/convertControls/ConvertDetails";
import {
  getConvertKinds,
  makeConvertForKind,
} from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/convertDefaults/convertDefaults";
import type { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { ConvertKind } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/convertDefaults/convertDefaults";
import type { ReactNode } from "react";

type Convert = CrosswalkMapping.Convert;
type OnConvert = (convert: Convert | undefined) => void;

function useConvertKindLabels(): Record<ConvertKind, string> {
  const { t } = useLingui();
  return {
    none: t`No change`,
    parse_date: t`Read as a date`,
    pad_text: t`Pad with zeros`,
    multiply: t`Multiply`,
    trim_and_fix_case: t`Trim spaces`,
  };
}

type Props = {
  convert: Convert | undefined;
  /** The source column's type, which decides whether padding is offered. */
  sourceDataType: AvaDataType.T | undefined;
  detectedDateFormat: string | undefined;
  onChange: OnConvert;
};

/**
 * Change the values: no change, read as a date, pad with zeros, multiply,
 * or trim spaces, each with its own settings below the Select.
 */
export function ConvertControl(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const labels = useConvertKindLabels();
  const { convert } = props;
  const offered = getConvertKinds(props.sourceDataType);
  const kinds =
    convert && !offered.includes(convert.kind)
      ? [...offered, convert.kind]
      : offered;
  return (
    <Stack gap="xs">
      <Select
        size="xs"
        label={t`Change the values`}
        allowDeselect={false}
        value={convert?.kind ?? "none"}
        data={kinds.map((kind) => {
          return { value: kind, label: labels[kind] };
        })}
        onChange={(value) => {
          const kind = kinds.find((candidate) => {
            return candidate === value;
          });
          if (kind) {
            props.onChange(
              makeConvertForKind({
                kind,
                current: convert,
                detectedDateFormat: props.detectedDateFormat,
              }),
            );
          }
        }}
      />
      <ConvertDetails convert={convert} onChange={props.onChange} />
    </Stack>
  );
}
