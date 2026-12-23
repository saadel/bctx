# bctx

A single-binary, pure-Blood local codebase context engine for AI coding agents.

- **Pure Blood, zero `unsafe`, zero C/Tree-sitter FFI.** Built directly on Blood's `sql` / `sql.sqlite` (`bsqlite`) with an embedded SQLite + FTS5 index (`.bctx/index.db`).
- **4 token-budgeted tools** over both CLI and JSON-RPC 2.0 stdio MCP (`2024-11-05`): `repo_map`, `context_slice`, `impact_radius`, and `fast_search`.
- **Deterministic tests via typed effects:** All filesystem access declares `needs { std.sys.Fs }`, so walker, indexer, tool, and MCP tests run against `std.sys.MemFs`.
- **Incremental indexing:** `mtime_ns + size` fast path with 64-bit FNV-1a content-hash fallback, nested `.gitignore` parsing, binary detection, and stale-file pruning in a single SQLite write transaction.
- **Languages:** TypeScript/JS (`.ts`, `.tsx`, `.mts`, `.cts`, `.js`, `.jsx`, `.mjs`, `.cjs`), Python (`.py`, `.pyi`), and Blood (`.blood`).

## Install & Build

Requires the [Blood toolchain](https://github.com/anomalyco/blood) (`v0.0.19`):

```sh
curl -fsSL https://github.com/anomalyco/blood/raw/HEAD/tools/install/install.sh | sh
export PATH="$HOME/.blood/bin:$PATH"

git clone https://github.com/saadel/bctx && cd bctx
blood build bctx.main -o bctx --release
```

This produces a single **5.5 MB** native binary (`./bctx`).

## Why Agents Use It (Token Receipt)

Measured on this repository (~4 chars/token, comparing full file reads vs. `bctx`):

| Task | Raw file reads | `bctx` output | Reduction |
|---|---:|---:|---:|
| Orient on repo (`bctx map -m 400`) | 31,400 tokens (10 source files) | **384 tokens** | **98.8%** |
| Inspect `index_repo` + caller/db (`bctx slice index_repo -m 350`) | 7,565 tokens (3 files) | **350 tokens** | **95.4%** |
| Impact of changing `scan_file` (`bctx impact scan_file`) | 6,664 tokens (6 files) | **131 tokens** | **98.0%** |

## CLI Usage

```sh
bctx index [path] [--db db_path]                         # Build or incrementally update .bctx/index.db
bctx map [-m max_tokens] [-p path] [--db db_path]         # Centrality-ranked tree + exported signatures
bctx slice <target> [-m max_tokens] [-p path] [--db path] # Definition + callers + callees + referenced types
bctx impact <file_or_symbol> [-p path] [--db db_path]     # Transitive downstream files, symbols, and tests
bctx search <query> [-l limit] [-p path] [--db db_path]   # Hybrid FTS5 + BM25 + exact/trigram search
bctx mcp [-p path] [--db db_path]                         # Run JSON-RPC 2.0 MCP server over stdio
bctx ui [-p path] [--db db_path] [--port 4321]            # Launch local web UI dashboard on 127.0.0.1:<port>
```

### Local Web UI (`bctx ui`)

`bctx ui` embeds a single-page dark-mode dashboard served directly by Blood's `pkg/http` (`127.0.0.1:<port>`, default `4321`) with zero external frontend build steps or OS graphics dependencies:

- **Top bar:** Repository path, file/symbol/edge counts, database size, **Re-index** button with live ms timing, and cumulative **Tokens Saved** counter.
- **Search & Slice Inspector:** Instant `fast_search` results with click-to-inspect `context_slice` view showing `tokens_served` vs. `raw_tokens_estimate`.
- **Interactive Impact Graph:** Inline SVG node-edge graph of callers, callees, and downstream test files from `/api/impact`.
- **Live MCP & CLI Feed:** Auto-polling (every 2s) telemetry table recorded in `.bctx/index.db` (`telemetry` table, SQLite WAL mode with `busy_timeout=5000` for concurrent `bctx mcp` writes and `bctx ui` reads).

JSON API endpoints: `GET /api/stats`, `GET /api/telemetry?limit=50`, `GET /api/search?q=<query>&limit=25`, `GET /api/slice?target=<symbol>&max_tokens=2000`, `GET /api/impact?target=<file_or_symbol>`, `POST /api/reindex`.

Example output (`bctx slice index_repo -m 350`):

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
47|
48|     let seen_paths: Set<str> = Set.new()
49|     let pending: Vec<PendingIndexFile> = []
50|     let touches: Vec<PendingTouch> = []
51|     let files_unchanged: u64 = 0
```

## MCP Configuration

### OpenCode (`opencode.json`)

```json
{
  "mcp": {
    "bctx": { "type": "local", "command": ["/path/to/bctx", "mcp", "-p", "."] }
  }
}
```

### Claude Code (`~/.claude.json` or `.mcp.json`)

```json
{
  "mcpServers": {
    "bctx": { "command": "/path/to/bctx", "args": ["mcp", "-p", "."] }
  }
}
```

## Benchmarks

Measured on Apple Silicon (`macOS 27.0.1`, `arm64`, Blood `v0.0.19` `--release` / `-O3`):

### `anomalyco/blood` (`v0.0.19`) end-to-end CLI

| Workload | Result | Time |
|---|---:|---:|
| `bctx index` (cold, full repo) | 5,768 files · 3,675,769 lines · 128,387 symbols · 670,230 edges (181 MB DB) | **27.26s** |
| `bctx index` (incremental, 0 changed) | 5,768 files checked | **355.72ms** |
| `bctx slice parse_u64` | Full definition + callers/callees/types | **0.21s** |
| `bctx impact hash_bytes` | 154 downstream files across 670,230 edges | **0.38s** |
| `bctx search parse_u64` | Hybrid FTS5 + BM25 + exact/ref boost | **1.55s** (`0.22s` user) |
| `bctx index std/` (cold) | 600 files · 17,762 symbols · 73,274 edges | **2.35s** |
| `bctx index std/` (incremental) | 600 files checked | **31.52ms** |

### Warm MCP vs. Cold CLI

One-shot CLI invocations cold-open the SQLite database on every command (so most of `bctx search`'s `1.55s` wall time on the 181 MB DB is startup + cold open, vs. `0.22s` user CPU). **`bctx mcp` keeps a single `sql.Db` handle open across the entire stdio session**, delivering sub-millisecond queries on this repo:

| MCP call (`tools/call`, warm session) | Latency |
|---|---:|
| `initialize` (cold startup) | 3.62 ms |
| `context_slice` (`index_repo`) | **0.26 ms** |
| `impact_radius` (`scan_file`) | **0.27 ms** |
| `repo_map` (`max_tokens: 400`) | **0.90 ms** |
| `fast_search` (`repo_map`) | **1.84 ms** |

### Microbenchmarks (`blood bench --samples 10`, `-O3`)

| Benchmark | Median | p95 | Peak RSS |
|---|---:|---:|---:|
| `bctx.bench_glob_match` | 809.7 ns/iter | 978.2 ns/iter | 1.8 MiB |
| `bctx.bench_scan_blood` | 5.46 µs/iter | 6.10 µs/iter | 1.9 MiB |
| `bctx.bench_scan_python` | 5.84 µs/iter | 6.35 µs/iter | 1.9 MiB |
| `bctx.bench_hash_fnv1a` (4 KiB) | 6.28 µs/iter | 7.31 µs/iter | 1.9 MiB |
| `bctx.bench_scan_ts` | 12.16 µs/iter | 12.51 µs/iter | 1.9 MiB |

## Development

```sh
blood check
blood test
blood bench --samples 10
blood build bctx.main -o bctx --release
```

### Architecture

- `src/walker.blood` — `.gitignore`-aware directory walker (`needs { std.sys.Fs }`), iterative DP glob matcher, binary detection, FNV-1a content hashing.
- `src/scanner/{common,ts_js,python,blood}.blood` — hand-written structural scanners for symbols, line ranges, imports, call edges, and signature type refs.
- `src/db.blood` — embedded SQLite schema (`files`, `symbols`, `edges`, external-content FTS5 `fts_symbols` with triggers) via `sql` / `sql.sqlite`.
- `src/indexer.blood` — single-transaction incremental indexer.
- `src/tools.blood` — `repo_map`, `context_slice`, `impact_radius`, and `fast_search` with strict `max_tokens` budgeting (~4 chars/token).
- `src/mcp.blood` — JSON-RPC 2.0 stdio MCP server using `@derive(std.Json)` and `std.json.Cursor`.
- `main.blood` — CLI using `@derive(cli.Command)`.

> Note: Blood's `bsqlite` (`v0.0.19`) does not yet implement `tokenize='trigram'` or the SQL `bm25()` function (`Error.Unsupported`). `bctx` uses a real FTS5 `unicode61` virtual table with triggers for candidate indexing and layers pure-Blood Okapi BM25 (`k1=1.2, b=0.75`), trigram fuzzy overlap, and reference-count boosting in `src/tools.blood`.
