# bctx

[![GitHub Downloads](https://img.shields.io/github/downloads/saadel/bctx/total?label=github%20downloads)](https://github.com/saadel/bctx/releases)
[![npm Downloads](https://img.shields.io/npm/dm/@saadel/bctx?label=npm%20downloads)](https://www.npmjs.com/package/@saadel/bctx)

A single-binary local codebase context engine for AI coding agents, written in Blood.

AI coding agents burn context windows grepping and reading entire files just to trace one function. Run `bctx index` once, point your agent at `bctx mcp`, and it gets symbol definitions, call graphs, and downstream impact in sub-millisecond queries capped to a strict token budget.

- **Zero `unsafe`, zero C/Tree-sitter FFI.** Embedded SQLite + FTS5 index (`.bctx/index.db`) via Blood's `sql.sqlite` (`bsqlite`).
- **4 token-budgeted tools** over CLI and JSON-RPC 2.0 stdio MCP (`2024-11-05`): `repo_map`, `context_slice`, `impact_radius`, `fast_search`.
- **Incremental indexing:** `mtime_ns + size` fast path with FNV-1a fallback, `.gitignore` support, binary detection, and stale-file pruning in one write transaction.
- **Languages:** TypeScript/JS (`.ts`, `.tsx`, `.mts`, `.cts`, `.js`, `.jsx`, `.mjs`, `.cjs`), Python (`.py`, `.pyi`), Blood (`.blood`).

## Token Receipt

Measured on this repo (~4 chars/token, full file reads vs. `bctx`):

| Task | Raw reads | `bctx` | Reduction |
|---|---:|---:|---:|
| Orient (`bctx map -m 400`) | 31,400 tokens (10 files) | **384 tokens** | **98.8%** |
| Inspect `index_repo` (`bctx slice index_repo -m 350`) | 7,565 tokens (3 files) | **350 tokens** | **95.4%** |
| Impact of `scan_file` (`bctx impact scan_file`) | 6,664 tokens (6 files) | **131 tokens** | **98.0%** |

## Install & Build

### Homebrew

```sh
brew install saadel/tap/bctx
```

### npm

```sh
npm install -g @saadel/bctx
# or run directly:
npx -y @saadel/bctx mcp -p .
```

### From source

Requires [Blood](https://github.com/anomalyco/blood) (`v0.0.25`):

```sh
curl -fsSL https://github.com/anomalyco/blood/raw/HEAD/tools/install/install.sh | sh
export PATH="$HOME/.blood/bin:$PATH"

git clone https://github.com/saadel/bctx && cd bctx
blood build bctx.main -o bctx --release
```

Produces a **6.2 MB** native binary (`./bctx`).

## Agent Skill (Recommended)

For zero standing schema overhead in any agent with a shell (Claude Code, OpenCode, Cursor, Codex, Antigravity), drop the skill into your repo:

```sh
bctx init --skill -p .
```

Writes `.agents/skills/bctx/SKILL.md` (also checked into this repo at [skills/bctx/SKILL.md](skills/bctx/SKILL.md)), teaching agents the `map → search → slice → impact` loop with tight token budgets.

## MCP Setup

**OpenCode** (`opencode.json`):

```json
{
  "mcp": {
    "bctx": { "type": "local", "command": ["/path/to/bctx", "mcp", "-p", "."] }
  }
}
```

**Claude Code** (`~/.claude.json` or `.mcp.json`):

```json
{
  "mcpServers": {
    "bctx": { "command": "/path/to/bctx", "args": ["mcp", "-p", "."] }
  }
}
```

## CLI

```sh
bctx index [path] [--db db_path]                         # Build/update .bctx/index.db
bctx init --claude|--opencode|--cursor [-p path] [--bin]  # Write stdio MCP config
bctx map [-m max_tokens] [-p path] [--db db_path]         # Centrality-ranked tree + exported signatures
bctx slice <target> [-m max_tokens] [-p path] [--db path] # Definition + callers + callees + referenced types
bctx impact <file_or_symbol> [-p path] [--db db_path]     # Transitive downstream files, symbols, and tests
bctx search <query> [-l limit] [-p path] [--db db_path]   # Hybrid FTS5 + BM25 + exact/trigram search
bctx mcp [-p path] [--db db_path]                         # JSON-RPC 2.0 MCP server over stdio
bctx ui [-p path] [--db db_path] [--port 4321]            # Local web UI on 127.0.0.1:<port>
```

<details>
<summary>Example output (<code>bctx slice index_repo -m 350</code>)</summary>

```text
## fn index_repo (src/indexer.blood:37-153)
37| pub fn index_repo(root: str) -> IndexStats needs { std.sys.Fs, sql.Db } fails { std.sys.IoError, sql.Error } {
38|     init_schema()?
39|
40|     let walked = walk_repo(root)?
41|     let existing_rows = list_files()?
42|     let existing_map: Map<str, FileRow> = Map.new()
43|     for row in move existing_rows {
44|         let k = row.path.clone()
45|         existing_map.insert(move k, move row)
46|     }
```

</details>

## Web UI (`bctx ui`)

Embedded dark-mode dashboard served via Blood's `pkg/http` (zero frontend build step):

- **Stats & Re-index:** File/symbol/edge counts, DB size, cumulative tokens saved, live re-index trigger.
- **Search & Slice:** Instant `fast_search` with click-to-inspect `context_slice` (`tokens_served` vs. `raw_tokens_estimate`).
- **Impact Graph:** Inline SVG caller/callee/test graph from `/api/impact`.
- **Live Telemetry:** 2s-polling feed of MCP & CLI calls from the `telemetry` table (SQLite WAL + `busy_timeout=5000`).

Endpoints: `GET /api/stats`, `GET /api/telemetry?limit=50`, `GET /api/search?q=<q>&limit=25`, `GET /api/slice?target=<sym>&max_tokens=2000`, `GET /api/impact?target=<sym>`, `POST /api/reindex`.

## Benchmarks

Apple Silicon (`macOS 27.0.1`, `arm64`, Blood `v0.0.23` `--release` / `-O3`).

### `anomalyco/blood` (`v0.0.23`) CLI

| Workload | Result | Time |
|---|---:|---:|
| `bctx index` (cold) | 6,286 files · 147,049 symbols · 791,654 edges (143 MB DB) | **35.87s** |
| `bctx index` (incremental, 0 changed) | 6,286 files checked | **368.07ms** |
| `bctx slice parse_u64` | Definition + callers/callees/types | **0.26s** (`0.18s` user) |
| `bctx impact hash_bytes` | 81 downstream files across 791,654 edges | **0.46s** (`0.34s` user) |
| `bctx search parse_u64` | Hybrid FTS5 + BM25 + exact/ref boost | **0.40s** (`0.27s` user) |
| `bctx index std/` (cold / incremental) | 654 files · 19,927 symbols · 84,657 edges | **2.93s** / **34.21ms** |

### Warm MCP Session

`bctx mcp` holds a single `sql.Db` handle open across the stdio session (avoiding per-command cold DB opens):

| MCP `tools/call` | Latency |
|---|---:|
| `initialize` (cold startup) | 3.62 ms |
| `context_slice` (`index_repo`) | **0.26 ms** |
| `impact_radius` (`scan_file`) | **0.27 ms** |
| `repo_map` (`max_tokens: 400`) | **0.90 ms** |
| `fast_search` (`repo_map`) | **1.84 ms** |

<details>
<summary>Microbenchmarks (<code>blood bench --samples 10</code>, <code>-O3</code>)</summary>

| Benchmark | Median | p95 | Peak RSS |
|---|---:|---:|---:|
| `bctx.bench_glob_match` | 711.2 ns/iter | 777.1 ns/iter | 1.8 MiB |
| `bctx.bench_scan_blood` | 4.86 µs/iter | 5.01 µs/iter | 1.9 MiB |
| `bctx.bench_hash_fnv1a` (4 KiB) | 5.87 µs/iter | 5.93 µs/iter | 1.8 MiB |
| `bctx.bench_scan_python` | 5.96 µs/iter | 6.20 µs/iter | 1.9 MiB |
| `bctx.bench_scan_ts` | 11.78 µs/iter | 12.88 µs/iter | 1.9 MiB |

</details>

## Development & Architecture

```sh
blood check && blood test && blood bench --samples 10
```

All filesystem access declares `needs { std.sys.Fs }`, so tests run deterministically against `std.sys.MemFs`.

- `src/walker.blood` — `.gitignore`-aware walker, iterative DP glob matcher, binary detection, FNV-1a hashing.
- `src/scanner/{common,ts_js,python,blood}.blood` — structural scanners for symbols, line ranges, imports, call edges, type refs.
- `src/db.blood` — SQLite schema (`files`, `symbols`, `edges`, `fts_symbols`) via `sql.sqlite`.
- `src/indexer.blood` — single-transaction incremental indexer.
- `src/tools.blood` — `repo_map`, `context_slice`, `impact_radius`, `fast_search` with `max_tokens` budgeting.
- `src/mcp.blood` — JSON-RPC 2.0 stdio server (`@derive(std.Json)`, `std.json.Cursor`).
- `main.blood` — CLI (`@derive(cli.Command)`).

> `bsqlite` (`v0.0.23`) does not yet support `tokenize='trigram'` or SQL `bm25()`. `bctx` uses FTS5 `unicode61` for candidate indexing and computes Okapi BM25 (`k1=1.2, b=0.75`), trigram overlap, and ref-count boosting in `src/tools.blood`.
