"use strict";

const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const pkg = require("./package.json");
const REPO = "saadel/bctx";

function resolveTarget() {
  const key = `${process.platform}-${process.arch}`;
  switch (key) {
    case "darwin-arm64":
      return "macos-arm64";
    case "linux-x64":
      return "linux-x86_64";
    case "linux-arm64":
      return "linux-arm64";
    default:
      throw new Error(
        `Unsupported platform ${key}. Prebuilt binaries are available for darwin-arm64, linux-x64, and linux-arm64.`
      );
  }
}

async function fetchBuffer(url) {
  const res = await fetch(url, {
    redirect: "follow",
    headers: { "User-Agent": `bctx-npm/${pkg.version}` },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

async function ensureBinary() {
  const binDir = path.join(__dirname, "bin");
  const binPath = path.join(binDir, "bctx");
  if (fs.existsSync(binPath)) {
    return binPath;
  }

  const version = pkg.version;
  const target = resolveTarget();
  const archiveName = `bctx-${version}-${target}.tar.gz`;
  const baseUrl = `https://github.com/${REPO}/releases/download/v${version}`;

  const [sumsBuf, archiveBuf] = await Promise.all([
    fetchBuffer(`${baseUrl}/SHA256SUMS.txt`),
    fetchBuffer(`${baseUrl}/${archiveName}`),
  ]);

  const expectedLine = sumsBuf
    .toString("utf8")
    .split(/\r?\n/)
    .find((line) => line.trim().endsWith(archiveName));
  if (!expectedLine) {
    throw new Error(`Checksum for ${archiveName} not found in SHA256SUMS.txt`);
  }
  const expectedHash = expectedLine.trim().split(/\s+/)[0].toLowerCase();
  const actualHash = crypto.createHash("sha256").update(archiveBuf).digest("hex");
  if (actualHash !== expectedHash) {
    throw new Error(
      `SHA-256 mismatch for ${archiveName}: expected ${expectedHash}, got ${actualHash}`
    );
  }

  const tmpDir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "bctx-"));
  try {
    const archivePath = path.join(tmpDir, archiveName);
    fs.writeFileSync(archivePath, archiveBuf);
    execFileSync("tar", ["-xzf", archivePath, "-C", tmpDir]);
    const extractedBin = path.join(tmpDir, `bctx-${version}-${target}`, "bctx");
    if (!fs.existsSync(extractedBin)) {
      throw new Error(`Archive did not contain expected binary at ${extractedBin}`);
    }
    fs.mkdirSync(binDir, { recursive: true });
    fs.copyFileSync(extractedBin, binPath);
    fs.chmodSync(binPath, 0o755);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  return binPath;
}

if (require.main === module) {
  ensureBinary().catch((err) => {
    // Allow install to succeed when offline; bin/bctx.js will retry on first run.
    console.warn(`bctx: postinstall download skipped (${err.message})`);
  });
}

module.exports = { ensureBinary };
