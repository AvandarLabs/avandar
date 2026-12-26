import {
  isBoolean,
  isDate,
  isISODateString,
  isNullish,
  isNumber,
  isString,
} from "@avandar/utils";
import { Text } from "@mantine/core";
import { useI18nMessages } from "@ui/i18n/useI18nMessages";
import { NullOrUndefinedValueItem } from "./NullOrUndefinedValueItem";
import { TypedPrimitiveValueItem } from "./TypedPrimitiveValueItem/TypedPrimitiveValueItem";
import type {
  GenericRootData,
  PrimitiveValue,
  RenderAsTypeOptions,
} from "../ObjectDescriptionList.types";
import type { PrimitiveValueItemProps as Props } from "./PrimitiveValueItem.types";

/** Infers the built-in display type for an unconfigured primitive value. */
function _getPrimitiveRenderType(
  value: PrimitiveValue,
): RenderAsTypeOptions | undefined {
  if (isBoolean(value)) {
    return "boolean";
  }
  if (isDate(value) || isISODateString(value)) {
    return "date";
  }
  if (isNumber(value)) {
    return "number";
  }
  if (isString(value)) {
    return "text";
  }
  return undefined;
}

function _extractTypedRenderOptions<
  T extends PrimitiveValue,
  RootData extends GenericRootData | undefined,
>(
  props: Readonly<Props<T, RootData>>,
): Omit<
  Props<T, RootData>,
  | "value"
  | "editMode"
  | "rootData"
  | "parentObject"
  | "renderValue"
  | "renderEditableValue"
  | "renderAsType"
  | "renderNullString"
  | "renderUndefinedString"
> {
  const {
    value: _value,
    editMode: _editMode,
    rootData: _rootData,
    parentObject: _parentObject,
    renderValue: _renderValue,
    renderEditableValue: _renderEditableValue,
    renderAsType: _renderAsType,
    renderNullString: _renderNullString,
    renderUndefinedString: _renderUndefinedString,
    ...renderOptions
  } = props;
  return renderOptions;
}

/** Renders primitive display or edit values with optional custom renderers. */
export function PrimitiveValueItem<
  T extends PrimitiveValue,
  RootData extends GenericRootData | undefined,
>(props: Readonly<Props<T, RootData>>): JSX.Element {
  const { value, editMode = false } = props;
  const i18n = useI18nMessages();
  const customRenderer = editMode
    ? props.renderEditableValue
    : props.renderValue;
  const customValue = customRenderer?.(
    value,
    props.rootData as RootData,
    props.parentObject,
  );
  if (customValue !== undefined) {
    return <>{customValue}</>;
  }
  const renderAsType = props.renderAsType ?? _getPrimitiveRenderType(value);
  if (renderAsType !== undefined) {
    return (
      <TypedPrimitiveValueItem
        {..._extractTypedRenderOptions(props)}
        value={value}
        editMode={editMode}
        renderNullString={props.renderNullString}
        renderUndefinedString={props.renderUndefinedString}
        renderAsType={renderAsType}
      />
    );
  }
  if (isNullish(value)) {
    return (
      <NullOrUndefinedValueItem
        value={value}
        renderNullString={props.renderNullString ?? i18n.noValue}
        renderUndefinedString={props.renderUndefinedString ?? i18n.noValue}
      />
    );
  }
  return <Text>{String(value)}</Text>;
}
