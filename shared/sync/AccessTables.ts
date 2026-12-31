import { propEq } from "@avandar/utils";
import type { Catalog } from "@avandar/sync";

type AccessTable = { name: string; owner: string; reason: string };

const TABLES: AccessTable[] = [
  {
    name: "resource_shares",
    owner: "sharing",
    reason: "Shares change who can reach a resource.",
  },
  {
    name: "workspace_memberships",
    owner: "memberships",
    reason: "Memberships change workspace access.",
  },
  {
    name: "role_groups",
    owner: "permissions",
    reason: "Role presets determine application access.",
  },
  {
    name: "role_group_app_roles",
    owner: "permissions",
    reason: "Role matrices determine application access.",
  },
  {
    name: "user_groups",
    owner: "permissions",
    reason: "Groups are resource-share principals.",
  },
  {
    name: "user_group_memberships",
    owner: "permissions",
    reason: "Group memberships change inherited access.",
  },
  {
    name: "subscriptions",
    owner: "subscriptions",
    reason: "Subscription changes require server confirmation.",
  },
  {
    name: "workspace_invites",
    owner: "invitations",
    reason: "Invitations grant membership and roles.",
  },
];

const COMMANDS: Record<string, Record<string, string>> = {
  "src/clients/permissions/PermissionMembershipHelpers.ts": {
    _createRoleGroup: "permissions.assign-member-roles",
    saveUserGroupMemberships: "permissions.assign-user-groups",
    deleteCustomRoleGroup: "permissions.delete-role-group",
  },
  "src/clients/permissions/PermissionsClientOperations.ts": {
    saveMemberWorkspaceRoles: "permissions.assign-member-roles",
    _insertRoleGroupAppRoles: "permissions.save-role-group",
    createCustomRoleGroup: "permissions.save-role-group",
    updateCustomRoleGroup: "permissions.save-role-group",
    saveUserGroup: "permissions.save-user-group",
    deleteUserGroup: "permissions.delete-user-group",
  },
  "src/clients/permissions/ResourceShareClient.ts": {
    _updateShareById: "sharing.upsert",
    _insertShare: "sharing.upsert",
    _deleteResourceShare: "sharing.delete",
  },
  "src/clients/WorkspaceClient.ts": {
    _removeWorkspaceMember: "workspaces.remove-member",
  },
  "src/clients/SubscriptionClient.ts": {
    createFreeSubscription: "subscriptions.create-free",
  },
  "shared/workspaces/WorkspaceDeletion/WorkspaceDeletion.ts": {
    _deleteSubscription: "workspaces.delete",
  },
};

/**
 * App-specific command policy for coverage and catalog generation.
 * Row grants remain server facts. These tables cannot use generic sync CRUD.
 */
export const AccessTables = {
  /** Protected tables that generic sync CRUD cannot write. */
  definitions: TABLES,

  /** Finds the command policy for an application table. */
  get: (name: string): AccessTable | undefined => {
    return TABLES.find(propEq("name", name));
  },

  /** Names the existing command that owns a protected write at this helper. */
  getCommandFromCallSite: (
    site: Readonly<{ file: string; symbol: string; target: string }>,
  ): string | undefined => {
    return TABLES.some((table) => {
      return table.name === site.target;
    })
      ? COMMANDS[site.file]?.[site.symbol]
      : undefined;
  },

  /** Rejects missing schema facts or an unclassified helper table. */
  check: (
    options: Readonly<{
      schemaTables: readonly string[];
      helperTables: ReadonlyArray<{ table: string; evidence: string }>;
      definitions?: readonly AccessTable[];
    }>,
  ): void => {
    const definitions = options.definitions ?? TABLES;
    definitions.forEach((table) => {
      if (!options.schemaTables.includes(table.name)) {
        throw new Error(
          `Protected table ${table.name} is missing from the checked-in schema. Restore its schema or remove its command policy deliberately.`,
        );
      }
    });
    options.helperTables.forEach(({ table, evidence }) => {
      if (
        !definitions.some((entry) => {
          return entry.name === table;
        })
      ) {
        throw new Error(
          `Missing helper table ${table} at ${evidence}. Classify it in AccessTables before using it for access decisions.`,
        );
      }
    });
  },

  /** Applies command-only policy after collect validates the row grants. */
  apply: (catalog: Readonly<Catalog>): Catalog => {
    const applyTable = (table: Catalog["tables"][number]) => {
      if (
        !TABLES.some((policy) => {
          return policy.name === table.name;
        })
      ) {
        return table;
      }
      return {
        ...table,
        writable: false,
        deletable: false,
        columns: table.columns.map((column) => {
          return { ...column, writePolicy: "read_only" as const };
        }),
      };
    };
    return {
      ...catalog,
      tables: catalog.tables.map(applyTable),
      views: catalog.views.map(applyTable),
      commands: [
        ...catalog.commands,
        ...TABLES.map((table) => {
          return {
            table: table.name,
            kind: "command-only",
            owner: table.owner,
            reason: table.reason,
          };
        }),
      ],
    };
  },
};
