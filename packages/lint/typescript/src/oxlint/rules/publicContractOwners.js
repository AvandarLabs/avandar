import { getAttachedDocumentation } from "./attachedDocumentation.js";
import {
  getDeclarationFromStatement,
  getStaticMemberName,
} from "./publicExports.js";

function _getContainingScope(child) {
  let node = child.parent;
  while (node && node.type !== "Program" && node.type !== "TSModuleBlock") {
    node = node.parent;
  }
  return node;
}

function _getTypeDeclarations({ scope, name }) {
  if (!scope) {
    return [];
  }
  const declarations = scope.body
    .map(getDeclarationFromStatement)
    .filter((node) => {
      return (
        (node?.type === "TSInterfaceDeclaration" ||
          node?.type === "TSTypeAliasDeclaration") &&
        node.id.name === name
      );
    });
  return declarations.length
    ? declarations
    : _getTypeDeclarations({ scope: _getContainingScope(scope), name });
}

function _getOwnerParts({ owner, scope }) {
  switch (owner.type) {
    case "TSIntersectionType":
      return { references: owner.types };
    case "TSTypeLiteral":
      return { members: owner.members };
    case "TSInterfaceDeclaration":
      return { members: owner.body.body, references: owner.extends };
    case "TSTypeAliasDeclaration":
      return { references: [owner.typeAnnotation] };
    default: {
      const name = owner.typeName ?? owner.expression;
      const references =
        name?.type === "Identifier"
          ? _getTypeDeclarations({ scope, name: name.name })
          : [];
      return { references, isOpaque: references.length === 0 };
    }
  }
}

function _collectOwnerParts({ owners, scope, seen, members }) {
  let hasOpaqueOwner = false;
  owners.forEach((owner) => {
    if (seen.has(owner)) {
      return;
    }
    seen.add(owner);
    const ownerScope = _getContainingScope(owner) ?? scope;
    const {
      members: ownMembers,
      references,
      isOpaque,
    } = _getOwnerParts({ owner, scope: ownerScope });
    if (ownMembers) {
      members.push(...ownMembers);
    }
    if (references?.length) {
      const hasOpaqueReference = _collectOwnerParts({
        owners: references,
        scope: ownerScope,
        seen,
        members,
      });
      hasOpaqueOwner ||= hasOpaqueReference;
    }
    hasOpaqueOwner ||= isOpaque === true;
  });
  return hasOpaqueOwner;
}

/** Finds documented member names and unresolved parts of the owning types. */
export function getContractDocumentation({ sourceCode, scope, owners }) {
  const members = [];
  const hasOpaqueOwner = _collectOwnerParts({
    owners,
    scope,
    seen: new Set(),
    members,
  });
  const documentedKeys = new Set(
    members.flatMap((member) => {
      const name = getStaticMemberName(member);
      return name !== undefined && getAttachedDocumentation(sourceCode, member)
        ? [name]
        : [];
    }),
  );
  return { documentedKeys, hasOpaqueOwner };
}
