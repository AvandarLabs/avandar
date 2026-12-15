import type { ObjectPaths, PathValue, UnknownObject } from "@avandar/utils";
import type { UseFormReturnType as MantineUseFormReturnType } from "@mantine/form";
import type {
  GetInputPropsOptions,
  GetInputPropsReturnType,
  GetKeyAndPropsFn,
} from "@ui/hooks/useForm/useKeysAndPropsCallback";

type InsertListItemFn<FormValues extends UnknownObject> = <
  P extends keyof FormValues,
  ItemType extends (FormValues[P] extends ReadonlyArray<infer V> ? V : never),
>(
  path: P,
  item: ItemType,
) => void;

type RemoveListItemFn<FormValues extends UnknownObject> = <
  P extends keyof FormValues,
>(
  path: P,
  index: number,
) => void;

/**
 * An improved version of Mantine's `UseFormReturnType` with
 * significantly better type safety.
 *
 * This is an interface on purpose. Written as `Simplify<Omit<...> & {...}>`,
 * passing one generic form where another is expected makes TypeScript compare
 * the two member by member, expanding Mantine's `Path<FormValues>` each time.
 * With Mantine 10 that created millions of types and ran `tsc` out of memory.
 */
// oxlint-disable-next-line avandar/object-type-style -- Avoids type-check OOM
export interface FormType<
  FormValues extends UnknownObject,
  TransformedValues = FormValues,
  FormPath extends ObjectPaths<FormValues> = ObjectPaths<FormValues>,
> extends Omit<
  MantineUseFormReturnType<FormValues, TransformedValues>,
  | "values"
  | "key"
  | "setFieldValue"
  | "getInputProps"
  | "watch"
  | "insertListItem"
  | "removeListItem"
> {
  // Improve type-safety for `setFieldValue`
  setFieldValue: <P extends FormPath>(
    path: P,
    value:
      | PathValue<FormValues, P>
      | ((prevValue: PathValue<FormValues, P>) => PathValue<FormValues, P>),
    options?: {
      forceUpdate: boolean;
    },
  ) => void;

  // Improve type-safety for `getInputProps`
  getInputProps: (
    path: FormPath,
    options?: GetInputPropsOptions,
  ) => GetInputPropsReturnType;

  /**
   * Improved type-safety for Mantine's `form.watch`
   * @deprecated Use `useFieldWatch` instead
   */
  watch: <P extends FormPath>(
    path: P,
    subscriberFn: (payload: {
      previousValue: PathValue<FormValues, P>;
      value: PathValue<FormValues, P>;
      touched: boolean;
      dirty: boolean;
    }) => void,
  ) => void;

  /**
   * Improved type-safety for Mantine's `form.watch`
   *
   * This is an alias for Mantine's `form.watch`. The new name makes it
   * clearer that this function is a React hook.
   */
  useFieldWatch: <P extends FormPath>(
    path: P,
    subscriberFn: (payload: {
      previousValue: PathValue<FormValues, P>;
      value: PathValue<FormValues, P>;
      touched: boolean;
      dirty: boolean;
    }) => void,
  ) => void;

  // Improve type-safety for `insertListItem`
  insertListItem: InsertListItemFn<FormValues>;

  // Improve type-safety for `removeListItem`
  removeListItem: RemoveListItemFn<FormValues>;

  // Our own helper function to get `keys` and `props` bound to a base path
  keysAndProps: GetKeyAndPropsFn<FormValues, FormPath>;
}
