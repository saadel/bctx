---
name: bctx
description: Navigate, understand, and assess change impact in codebases using the `bctx` CLI before reading whole files. Use when orienting in a repo, tracing callers/callees, searching symbols, or checking blast radius before edits.
---

# bctx — Token-Budgeted Codebase Context

Use `bctx` before grepping or reading whole files in large repos (supports TS/JS, Python, and Blood; auto-indexes into `.bctx/index.db` on first query).

## Workflow

1. **Orient first:**
   ```sh
   bctx map -m 400
   ```
   Gives a centrality-ranked tree + exported signatures within ~400 tokens.

2. **Find a symbol or concept:**
   ```sh
   bctx search <query> -l 10
   ```

3. **Inspect definition + callers + callees + referenced types:**
   ```sh
   bctx slice <symbol> -m 350
   ```

4. **Check blast radius before editing a shared file or symbol:**
   ```sh
   bctx impact <file_or_symbol>
   ```

## Rules

- Keep `-m` budgets tight (`350–600` tokens) and only read full files when you need to edit lines outside the returned slice.
- After major refactors or branch switches, run `bctx index` to refresh `.bctx/index.db` (incremental via `mtime_ns + size` + FNV-1a).
- For monorepos or subdirectories, pass `-p <path>` to target a specific repo root.
