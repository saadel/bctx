# @saadel/bctx

Prebuilt native binary wrapper for [bctx](https://github.com/saadel/bctx) — a single-binary local codebase context engine for AI coding agents, written in Blood.

## Install

```sh
npm install -g @saadel/bctx
```

Or run directly with `npx` (e.g. in MCP configs):

```sh
npx -y @saadel/bctx mcp -p .
```

On install (or first run), this package downloads the matching prebuilt binary from [GitHub Releases](https://github.com/saadel/bctx/releases) (`macos-arm64`, `linux-x86_64`, `linux-arm64`) and verifies its SHA-256 digest against `SHA256SUMS.txt`.
