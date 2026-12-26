# Security Policy

## Supported Versions

Security fixes are actively maintained on the latest `4.x` release line:

| Version | Supported |
| ------- | --------- |
| `4.2.x` | Yes |
| `4.0.x` – `4.1.x` | Security patches backported via `4.2.x` |
| `< 4.0` | No |

## Threat Model & High-Priority Areas

Study Workbench processes untrusted external documents, archives, and agent-generated artifacts inside a user's local filesystem and Obsidian desktop environment. We treat the following classes of vulnerabilities as high priority:

1. **Path Traversal / Zip-Slip** in `pipeline/receive.mjs`, `pipeline/receive_zip.py`, `study-video-studio/engine/scripts/cloud_render_bridge.py`, and `sync_from_local.py`.
2. **Command / Shell Injection** when invoking external tools (`yt-dlp`, `whisper`, `remotion`, `git`) with untrusted filenames, URLs, or metadata.
3. **XSS / Unsafe DOM Injection** inside the Obsidian desktop plugin (`study-vault/.obsidian/plugins/study-workbench-bridge/main.js`).
4. **Artifact Tampering** bypassing SHA-256 verification in `final_manifest.json` or the cloud render bridge.
5. **Credential / Secret Leakage** in sync scripts, logs, or example configuration templates.

## Reporting a Vulnerability

Please **do not** report security vulnerabilities through public GitHub issues.

Instead, report vulnerabilities privately via one of the following channels:

1. **GitHub Security Advisories** (preferred): Open a private advisory at `https://github.com/rgbhub/study-workbench/security/advisories/new`.
2. **Direct maintainer contact**: Reach out via the GitHub profile contact listed at `https://github.com/rgbhub` with `[SECURITY] study-workbench` in the subject line.

Please include:
- A clear description of the vulnerability and its potential impact.
- Step-by-step reproduction instructions or a minimal proof-of-concept.
- Affected file paths, functions, and version/commit hash.

## Response Timeline

- **Acknowledgement**: Within 48 hours of receipt.
- **Triage & Assessment**: Within 5 business days.
- **Patch & Coordinated Disclosure**: Critical and high-severity issues are prioritized for an immediate patch release (`4.2.x`) with regression tests added to `pipeline/tests/` before public disclosure.
