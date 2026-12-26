# Security Policy

## Supported Versions

Only the latest release on the `main` branch receives security fixes.

## Reporting a Vulnerability

Please report security vulnerabilities privately using GitHub Security Advisories on this repository:

<https://github.com/saadel/bctx/security/advisories/new>

Do **not** open a public GitHub issue for security vulnerabilities.

Please include:
- A description of the issue and its potential impact.
- Steps to reproduce or a minimal proof of concept.
- The `bctx` commit/version and Blood toolchain version you tested with.

You can expect an acknowledgment within 7 days and a follow-up with triage status or a fix plan.

## Security Model

- `bctx` contains zero `unsafe` blocks and zero C/Tree-sitter FFI.
- All queries use parameterized SQL statements via Blood's `sql` / `sql.sqlite` (`bsqlite`) layers.
- `bctx ui` binds strictly to `127.0.0.1` (loopback only).
