/**
 * This file contains shared types for models that are reused by Supabase
 * edge functions.
 */
import type { Tables } from "$/types/database.types.ts";

/** Public type for db google token. */
export type DBGoogleToken = Tables<"tokens__google">;
