#!/usr/bin/env node
"use strict";

const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { ensureBinary } = require("../install.js");

async function main() {
  const binPath = path.join(__dirname, "bctx");
  if (!fs.existsSync(binPath)) {
    await ensureBinary();
  }
  const child = spawn(binPath, process.argv.slice(2), {
    stdio: "inherit",
    windowsHide: true,
  });
  child.on("error", (err) => {
    console.error(`bctx: failed to launch binary: ${err.message}`);
    process.exit(1);
  });
  child.on("exit", (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal);
    }
    process.exit(code ?? 1);
  });
}

main().catch((err) => {
  console.error(`bctx: ${err.message}`);
  process.exit(1);
});
