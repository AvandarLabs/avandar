import type { UUID } from "@avandar/utils";

/** Public type for base model. */
export type BaseModel<T extends string> = {
  id: UUID<T>;
};

/** Public type for persistable model. */
export type PersistableModel<T extends string> = BaseModel<T> & {
  createdAt: Date;
  updatedAt: Date;
};
