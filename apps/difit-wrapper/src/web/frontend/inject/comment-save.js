(function () {
  "use strict";

  // difit saves its entire optimistic snapshot, including on page unload.
  // Keep later writes behind the original tagged request until it succeeds.
  window.difCreateCommentSaveGate = function () {
    var pending = [];
    var tail = Promise.resolve();
    var activeLocal = 0;
    var unconfirmedLocal = null;
    var latestAck = null;
    var submissionOrder = 0;
    var prEvidence = new Map();
    var snapshots = new Map();
    var localWrites = new Set();

    function rememberAck(ack, prIds, order) {
      snapshots.set(ack.version, ack.body);
      if (snapshots.size > 16) snapshots.delete(snapshots.keys().next().value);
      var isCurrent = !latestAck || ack.version >= latestAck.version;
      if (!latestAck || ack.version > latestAck.version) latestAck = ack;
      prIds.forEach(function (id) {
        prEvidence.set(id, Math.max(prEvidence.get(id) || 0, order));
      });
      return isCurrent;
    }

    function settleLocal() {
      if (activeLocal || pending.length || !unconfirmedLocal || !latestAck) return;
      var additions = Array.from(prEvidence)
        .filter(function (entry) { return entry[1] > unconfirmedLocal.order; })
        .map(function (entry) { return entry[0]; });
      var confirmation = confirmationDelta(unconfirmedLocal, localWrites);
      var agrees = confirmation
        ? snapshotConfirmsDelta(confirmation, latestAck.body)
        : snapshotAgrees(unconfirmedLocal.body, latestAck.body, additions);
      if (agrees) {
        unconfirmedLocal = null;
        localWrites.clear();
      }
    }

    function baselineFor(body) {
      try {
        var version = JSON.parse(body).baseVersion;
        return snapshots.has(version) ? { version: version, body: snapshots.get(version) } : null;
      } catch (err) { return null; }
    }

    function offer(response, ack) {
      if (ack.version < latestAck.version) return new Response(null, { status: 409 });
      // difit calls and awaits json() after receiving the Response. Return the
      // eager parse so asynchronous body consumption cannot reorder versions.
      Object.defineProperty(response, "json", {
        configurable: true,
        value: function () {
          if (ack.version < latestAck.version) return Promise.reject(new Error("Stale difit comments response"));
          return Promise.resolve(ack.payload);
        }
      });
      return response;
    }

    function enqueue(operation) {
      var result = tail.then(operation);
      tail = result.catch(function () {});
      return result;
    }

    async function flushThrough(last, body) {
      while (pending.includes(last)) {
        var job = pending[0];
        if (job !== last || job.attempted) {
          if (!snapshotStillContains(job.body, body)) return new Response(null, { status: 409 });
        }
        job.attempted = true;
        var response = await job.send();
        if (!response.ok) return response;
        var confirmed = await confirmedSnapshot(response, false, job.prIds);
        if (!confirmed) return new Response(null, { status: 502 });
        var isCurrent = rememberAck(confirmed, job.prIds, job.order);
        pending.shift();
        settleLocal();
        if (job === last) return isCurrent ? offer(response, confirmed) : new Response(null, { status: 409 });
      }
      return null;
    }

    return {
      read: async function (send) {
        var response = await send();
        if (!response.ok) return response;
        var snapshot = await confirmedSnapshot(response, true);
        if (!snapshot) return new Response(null, { status: 502 });
        if (!rememberAck(snapshot, [], 0)) return new Response(null, { status: 409 });
        settleLocal();
        return offer(response, snapshot);
      },
      pr: function (send, body, prIds) {
        var job = { send: send, body: body, prIds: prIds || [], order: ++submissionOrder, attempted: false };
        pending.push(job);
        return enqueue(function () { return flushThrough(job, body); });
      },
      local: function (send, body) {
        var write = localIntent(body, baselineFor(body), ++submissionOrder);
        unconfirmedLocal = write;
        localWrites.add(write);
        activeLocal += 1;
        var last = pending[pending.length - 1];
        var result;
        try {
          result = last ? enqueue(async function () {
            var response = await flushThrough(last, body);
            return pending.includes(last) ? response : send();
          }) : send();
        } catch (err) {
          result = Promise.reject(err);
        }
        return Promise.resolve(result).then(async function (response) {
          if (response.ok) {
            var confirmed = await confirmedSnapshot(response);
            if (confirmed) {
              write.ackVersion = confirmed.version;
              rememberAck(confirmed, [], 0);
              return offer(response, confirmed);
            }
          }
          return response;
        }).finally(function () {
          activeLocal -= 1;
          settleLocal();
        });
      },
      canReload: function () { return pending.length === 0 && activeLocal === 0 && !unconfirmedLocal; }
    };
  };

  // A stale difit save can succeed while merging back messages that the
  // submitted snapshot deleted. Only the acknowledged server state counts.
  async function confirmedSnapshot(response, reading, prIds) {
    try {
      var payload = await response.clone().json();
      if ((!reading && !payload.success) || !Number.isSafeInteger(payload.version) || !Array.isArray(payload.threads)) {
        return null;
      }
      if (prIds && prIds.length) {
        var held = new Set(payload.threads.flatMap(function (thread) {
          return thread.messages.map(function (message) { return message.id; });
        }));
        if (!prIds.every(function (id) { return held.has(id); })) {
          return null;
        }
      }
      return { version: payload.version, body: JSON.stringify({ threads: payload.threads }), payload: payload };
    } catch (err) { return null; }
  }

  function snapshotAgrees(expected, confirmed, prIds) {
    if (!snapshotStillContains(expected, confirmed)) return false;
    if (!prIds.length) return snapshotStillContains(confirmed, expected);
    var originalIds = new Set(JSON.parse(expected).threads.flatMap(function (thread) {
      return thread.messages.map(function (message) { return message.id; });
    }));
    var adjusted = JSON.parse(confirmed).threads.map(function (thread) {
      thread.messages = thread.messages.filter(function (message) {
        return !prIds.includes(message.id) || originalIds.has(message.id);
      });
      return thread;
    }).filter(function (thread) { return thread.messages.length; });
    return snapshotStillContains(JSON.stringify({ threads: adjusted }), expected);
  }

  function localIntent(body, baseline, order) {
    var write = { body: body, order: order, ackVersion: null };
    try {
      if (baseline) {
        var expected = snapshotEntries(body);
        var delta = new Map();
        compareSnapshots(snapshotEntries(baseline.body), expected, delta);
        return Object.assign(write, { delta: delta, expected: expected, baseVersion: baseline.version });
      }
    } catch (err) { /* An unreadable request needs full snapshot confirmation. */ }
    return write;
  }

  function confirmationDelta(intent, writes) {
    if (!intent.expected) return null;
    var confirmation = new Map(intent.delta);
    try {
      writes.forEach(function (write) {
        if (write === intent) return;
        // Wait for acknowledgments before deciding which earlier writes the
        // latest base already includes. Difit responses can arrive out of order.
        if (write.ackVersion !== null && write.ackVersion <= intent.baseVersion) {
          writes.delete(write);
        } else if (write.delta) {
          write.delta.forEach(function (_, key) {
            confirmation.set(key, intent.expected.get(key));
          });
          // A stale merge can restore any submitted message or thread that
          // the latest snapshot dropped, even if the older save retained it.
          write.expected.forEach(function (_, key) {
            if (!intent.expected.has(key)) confirmation.set(key, undefined);
          });
        } else {
          // A write without a known base can replace the entire snapshot.
          compareSnapshots(snapshotEntries(write.body), intent.expected, confirmation);
        }
      });
      return confirmation;
    } catch (err) { return null; }
  }

  function compareSnapshots(before, expected, delta) {
    new Set([...before.keys(), ...expected.keys()]).forEach(function (key) {
      if (before.get(key) !== expected.get(key)) delta.set(key, expected.get(key));
    });
  }

  function snapshotConfirmsDelta(delta, confirmed) {
    try {
      var actual = snapshotEntries(confirmed);
      return Array.from(delta).every(function (entry) {
        return actual.get(entry[0]) === entry[1];
      });
    } catch (err) { return false; }
  }

  function anchorKey(thread) {
    var position = thread.position || {};
    var line = position.line;
    var range = line && typeof line === "object" ? [line.start, line.end] : line;
    return JSON.stringify([thread.filePath, position.side, range]);
  }

  function snapshotEntries(body) {
    var entries = new Map();
    JSON.parse(body).threads.forEach(function (thread) {
      entries.set(JSON.stringify([thread.id]), anchorKey(thread));
      thread.messages.forEach(function (message) {
        entries.set(JSON.stringify([thread.id, message.id]), message.body || "");
      });
    });
    return entries;
  }

  // difit 5 writes the optimistic thread array synchronously before its
  // POST effect. Observe that write to identify the PR submission. In the
  // wrapper, comments are loaded from the server on each page load.
  window.difWatchCommentStorage = function (storage, capture) {
    var seenByKey = new Map();
    var getItem = Storage.prototype.getItem;
    var setItem = Storage.prototype.setItem;
    for (var index = 0; index < storage.length; index += 1) {
      var key = storage.key(index);
      var context = parseContext(key, getItem.call(storage, key));
      if (context && (context.threads && context.threads.length || context.comments && context.comments.length)) {
        setItem.call(storage, key, withoutComments(context));
      }
    }
    Storage.prototype.getItem = function (key) {
      var value = getItem.call(this, key);
      var context = this === storage && parseContext(key, value);
      return context ? withoutComments(context) : value;
    };
    Storage.prototype.setItem = function (key, value) {
      var context = this === storage && parseContext(key, value);
      if (!context) return setItem.call(this, key, value);
      var seen = seenByKey.get(key) || new Set();
      var added = [];
      (context.threads || []).forEach(function (thread) {
        thread.messages.forEach(function (message) {
          if (!seen.has(message.id)) added.push(message);
          seen.add(message.id);
        });
      });
      seenByKey.set(key, seen);
      if (added.length) capture(added);
      return setItem.call(this, key, withoutComments(context));
    };
  };

  function parseContext(key, value) {
    if (!String(key).startsWith("difit-storage-v1/")) return null;
    try {
      var context = JSON.parse(value);
      return context && (Array.isArray(context.threads) || Array.isArray(context.comments)) ? context : null;
    } catch (err) { return null; }
  }

  function withoutComments(context) {
    if (Array.isArray(context.threads)) context.threads = [];
    if (Array.isArray(context.comments)) context.comments = [];
    return JSON.stringify(context);
  }

  function snapshotStillContains(originalBody, currentBody) {
    try {
      var original = JSON.parse(originalBody).threads;
      var current = JSON.parse(currentBody).threads;
      return original.every(function (thread) {
        var held = current.find(function (candidate) { return candidate.id === thread.id; });
        if (!held || anchorKey(held) !== anchorKey(thread)) {
          return false;
        }
        return thread.messages.every(function (message) {
          return held.messages.some(function (candidate) {
            return candidate.id === message.id && candidate.body === message.body;
          });
        });
      });
    } catch (err) {
      return false;
    }
  }
})();
