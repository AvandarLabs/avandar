"use strict";

const fs = require("node:fs");
const vm = require("node:vm");

function createGate() {
  const source = fs.readFileSync(
    new URL(
      "../../../src/web/frontend/inject/comment-save.js",
      require("node:url").pathToFileURL(__filename),
    ),
    "utf8",
  );
  const window = {};
  vm.runInNewContext(source, { window, Response });
  return window.difCreateCommentSaveGate();
}

function snapshot(body) {
  return JSON.stringify({
    threads: [
      { id: "pr-thread", messages: [{ id: "pr-id", body, author: "User" }] },
    ],
  });
}

const original = snapshot("draft for PR");

function acceptSnapshot(body, merged = false, version = 1) {
  return Response.json({
    success: true,
    threads: JSON.parse(body).threads,
    merged,
    version,
  });
}

module.exports = { acceptSnapshot, createGate, original, snapshot };
