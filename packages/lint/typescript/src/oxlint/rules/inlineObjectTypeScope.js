const THIS_TYPES = new Set(["TSThisType", "ThisExpression"]);

function _isWithin({ inner, outer }) {
  return inner.range[0] >= outer.range[0] && inner.range[1] <= outer.range[1];
}

function _isNodeOrDescendant({ node, ancestor }) {
  if (!node) {
    return false;
  }
  return (
    node === ancestor || _isNodeOrDescendant({ node: node.parent, ancestor })
  );
}

function _isScopeInChain({ scope, chainStart }) {
  if (!chainStart) {
    return false;
  }
  return (
    chainStart === scope ||
    _isScopeInChain({ scope, chainStart: chainStart.upper })
  );
}

function _findVariable({ scope, name }) {
  if (!scope) {
    return undefined;
  }
  return scope.set.get(name) ?? _findVariable({ scope: scope.upper, name });
}

/**
 * Tells whether `variable`'s name, looked up from `scope`, finds the same
 * declaration. A class declaration binds its name both inside the class and
 * around it.
 */
function _isSameDeclarationFrom({ variable, scope }) {
  const found = _findVariable({ scope, name: variable.name });
  return (
    found === variable ||
    (found?.defs[0] !== undefined &&
      found.defs[0].node === variable.defs[0]?.node)
  );
}

/**
 * Returns the scope a declaration placed directly above `statement` would
 * belong to: the first scope outward from `node` that `statement` does not
 * itself create or contain.
 */
export function getInsertionScope({ sourceCode, node, statement }) {
  const climb = (scope) => {
    return scope &&
      _isNodeOrDescendant({ node: scope.block, ancestor: statement })
      ? climb(scope.upper)
      : scope;
  };
  return climb(sourceCode.getScope(node));
}

function _isDeclaredTypeParameter(variable) {
  const [definition] = variable.defs;
  return (
    variable.defs.length === 1 &&
    definition.node.type === "TSTypeParameter" &&
    definition.node.parent.type === "TSTypeParameterDeclaration"
  );
}

/**
 * Lists the type parameters that the names written inside `node` need from
 * between `node` and the insertion scope, or returns `undefined` when a name
 * cannot be passed along. A name that is unresolved, declared inside `node`,
 * or visible from the insertion scope already means the same thing there.
 * A function's or class's type parameter can be passed to the alias.
 * Anything else in between, such as a parameter read by `typeof`, or an
 * `infer` or mapped-type key from an enclosing type, exists only where
 * `node` is written.
 */
function _getNeededTypeParameters({ sourceCode, node, insertionScope }) {
  const references = sourceCode.scopeManager.scopes.flatMap((scope) => {
    return scope.references.filter((reference) => {
      return _isWithin({ inner: reference.identifier, outer: node });
    });
  });
  const needed = references.map((reference) => {
    const variable = reference.resolved;
    if (
      !variable ||
      _isScopeInChain({ scope: variable.scope, chainStart: insertionScope }) ||
      _isSameDeclarationFrom({ variable, scope: insertionScope }) ||
      variable.defs.every((definition) => {
        return _isWithin({ inner: definition.name, outer: node });
      })
    ) {
      return [];
    }
    return _isDeclaredTypeParameter(variable)
      ? [variable.defs[0].node]
      : undefined;
  });
  return needed.includes(undefined) ? undefined : needed.flat();
}

function _closeOverConstraints({ sourceCode, insertionScope, found, pending }) {
  const [typeParameter, ...rest] = pending;
  if (!typeParameter) {
    return [...found].sort((first, second) => {
      return first.range[0] - second.range[0];
    });
  }
  const needed = typeParameter.constraint
    ? _getNeededTypeParameters({
        sourceCode,
        node: typeParameter.constraint,
        insertionScope,
      })
    : [];
  if (!needed) {
    return undefined;
  }
  const added = [...new Set(needed)].filter((candidate) => {
    return !found.has(candidate);
  });
  return _closeOverConstraints({
    sourceCode,
    insertionScope,
    found: new Set([...found, ...added]),
    pending: [...rest, ...added],
  });
}

/**
 * Returns the type parameters an alias of `node` declared in
 * `insertionScope` must take, in declaration order: those `node` uses and
 * those their constraints use. Returns `undefined` when `node` cannot be
 * written there with the same meaning, including when it holds a `this`
 * type or `typeof this`, which refer to where `node` is written. A `this`
 * parameter of a function type inside `node` moves with it unchanged.
 */
export function getAliasTypeParameters({ sourceCode, node, insertionScope }) {
  const hasThis = sourceCode.getTokens(node).some((token) => {
    return (
      token.value === "this" &&
      THIS_TYPES.has(sourceCode.getNodeByRangeIndex(token.range[0])?.type)
    );
  });
  const needed = hasThis
    ? undefined
    : _getNeededTypeParameters({ sourceCode, node, insertionScope });
  return (
    needed &&
    _closeOverConstraints({
      sourceCode,
      insertionScope,
      found: new Set(needed),
      pending: [...new Set(needed)],
    })
  );
}
