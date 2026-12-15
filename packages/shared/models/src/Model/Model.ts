/* oxlint-disable typescript/no-namespace */
import { ModelModule } from "@models/Model/ModelModule/ModelModule.ts";
import type {
  ModelBase,
  ModelType,
  ModelTypedId,
  ModelVersioned,
} from "@models/Model/Model.types.ts";
import type { EmptyObject } from "type-fest";

/** Defines named models and their runtime data contracts. */
export const Model = ModelModule;

export namespace Model {
  /** Public type for base. */
  export type Base<
    MType extends string = string,
    MProps extends Record<string, unknown> = EmptyObject,
  > = ModelBase<MType, MProps>;

  /** A model that has a version field. */
  export type Versioned<
    MType extends string = string,
    Version extends number = number,
    MProps extends Record<string, unknown> = EmptyObject,
  > = ModelVersioned<MType, Version, MProps>;

  /** Utility type: gets the string type of a model. */
  export type Type<M extends Base<string>> = ModelType<M>;

  /**
   * Get the `id` type of a model coupled with the model type key.
   *
   * Example:
   * ```ts
   * type MyType = TypedId<Model<"User">>;
   * // TypedId = { __type: "User", id: UserId }
   * ```
   */
  export type TypedId<M extends Base<string> & { id: unknown }> =
    ModelTypedId<M>;
}
