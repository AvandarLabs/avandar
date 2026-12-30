import { Dexie } from "dexie";
import { DexieDBVersionManager } from "@/clients/dexie/DexieDBVersionManager";
import type { AvaDexieSchemas } from "./dexieVersions.types";

/** Underlying IndexedDB instance backing all AvaDexie versions. */
export const avaDexieDb = new Dexie("AvandarDB");

/** Ava dexie version manager available to dexie versions callers. */
export const AvaDexieVersionManager =
  DexieDBVersionManager.make<AvaDexieSchemas>();
