import { DateFormatControl } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/convertControls/DateFormatControl";
import { LetterCaseControl } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/convertControls/LetterCaseControl";
import { MultiplyControl } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/convertControls/MultiplyControl";
import { PadLengthInput } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/convertControls/PadLengthInput";
import type { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping";
import type { ReactNode } from "react";

type Props = {
  convert: CrosswalkMapping.Convert | undefined;
  onChange: (convert: CrosswalkMapping.Convert | undefined) => void;
};

/** The chosen conversion's own settings. */
export function ConvertDetails(props: Readonly<Props>): ReactNode {
  const { convert, onChange } = props;
  switch (convert?.kind) {
    case "parse_date":
      return <DateFormatControl format={convert.format} onChange={onChange} />;
    case "pad_text":
      return <PadLengthInput length={convert.length} onChange={onChange} />;
    case "multiply":
      return <MultiplyControl factor={convert.factor} onChange={onChange} />;
    case "trim_and_fix_case":
      return (
        <LetterCaseControl
          letterCase={convert.letterCase}
          onChange={onChange}
        />
      );
    default:
      return null;
  }
}
