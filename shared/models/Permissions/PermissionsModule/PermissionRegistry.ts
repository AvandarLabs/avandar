import type {
  AppType,
  PermissionKey,
  RoleLevel,
} from "$/models/Permissions/Permissions.types.ts";

/** Full catalog: each app defines permission keys granted at each role tier. */
type PermissionRegistryType = Readonly<{
  [A in AppType]: {
    readonly [R in RoleLevel]: readonly PermissionKey[];
  };
}>;

/**
 * Frozen permission keys per `(app_type, role_level)` for UI catalog checks.
 */
export const PermissionRegistry = {
  /** Data sources exposed by `PermissionRegistry`. */
  data_sources: {
    viewer: [
      "data_sources__can_view_dataset",
      "data_sources__can_list_sources",
      "data_sources__can_view_dictionaries",
    ] as const,
    editor: [
      "data_sources__can_view_dataset",
      "data_sources__can_list_sources",
      "data_sources__can_edit_dataset",
      "data_sources__can_create_dataset",
      "data_sources__can_view_dictionaries",
      "data_sources__can_edit_dictionaries",
      "data_sources__can_edit_crosswalks",
    ] as const,
    admin: [
      "data_sources__can_view_dataset",
      "data_sources__can_list_sources",
      "data_sources__can_edit_dataset",
      "data_sources__can_create_dataset",
      "data_sources__can_manage_sources",
      "data_sources__can_view_dictionaries",
      "data_sources__can_edit_dictionaries",
      "data_sources__can_edit_crosswalks",
    ] as const,
  },
  /** Data explorer exposed by `PermissionRegistry`. */
  data_explorer: {
    viewer: [
      "data_explorer__can_run_query",
      "data_explorer__can_view_results",
    ] as const,
    editor: [
      "data_explorer__can_run_query",
      "data_explorer__can_view_results",
      "data_explorer__can_save_query",
    ] as const,
    admin: [
      "data_explorer__can_run_query",
      "data_explorer__can_view_results",
      "data_explorer__can_save_query",
      "data_explorer__can_manage_explorer",
    ] as const,
  },
  /** Dashboards exposed by `PermissionRegistry`. */
  dashboards: {
    viewer: ["dashboards__can_view_dashboard"] as const,
    editor: [
      "dashboards__can_view_dashboard",
      "dashboards__can_edit_dashboard",
    ] as const,
    admin: [
      "dashboards__can_view_dashboard",
      "dashboards__can_edit_dashboard",
      "dashboards__can_manage_dashboards",
      // Server-side counterpart:
      // util__auth_user_meets_min_app_role(workspace_id, 'dashboards',
      // 'admin'), enforced by tr__dashboards__enforce_publish_publicly. Keep
      // the two in step: this registry is a UI catalog and grants nothing on
      // its own.
      "dashboards__can_publish_publicly",
    ] as const,
  },
  /** Gis exposed by `PermissionRegistry`. */
  gis: {
    viewer: ["gis__can_view_map"] as const,
    editor: [
      "gis__can_view_map",
      "gis__can_edit_map",
      "gis__can_create_map",
    ] as const,
    admin: [
      "gis__can_view_map",
      "gis__can_edit_map",
      "gis__can_create_map",
      "gis__can_manage_maps",
    ] as const,
  },
  /** Case types exposed by `PermissionRegistry`. */
  case_types: {
    viewer: ["case_types__can_view_case_type"] as const,
    editor: [
      "case_types__can_view_case_type",
      "case_types__can_create_case_type",
      "case_types__can_edit_case_type",
      // Server-side counterpart: the `individuals` INSERT and UPDATE policies
      // accept a `case_types` editor, so a refresh can write records.
      "case_types__can_sync_records",
    ] as const,
    admin: [
      "case_types__can_view_case_type",
      "case_types__can_create_case_type",
      "case_types__can_edit_case_type",
      "case_types__can_sync_records",
      "case_types__can_delete_case_type",
    ] as const,
  },
  /** Case records exposed by `PermissionRegistry`. */
  case_records: {
    viewer: ["case_records__can_view_record"] as const,
    editor: [
      "case_records__can_view_record",
      "case_records__can_edit_record",
      "case_records__can_sync_records",
    ] as const,
    admin: [
      "case_records__can_view_record",
      "case_records__can_edit_record",
      "case_records__can_sync_records",
      "case_records__can_delete_record",
    ] as const,
  },
  /** Settings exposed by `PermissionRegistry`. */
  settings: {
    viewer: [] as const,
    editor: [] as const,
    admin: [
      "settings__can_manage_workspace_users",
      "settings__can_manage_roles_and_tags",
      "settings__can_manage_billing",
      "settings__can_manage_plugins",
    ] as const,
  },
} as const satisfies PermissionRegistryType;
