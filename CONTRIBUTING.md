# Contributing to Study Workbench

Thank you for considering contributing to **Study Workbench**! Every bug report, documentation fix, test case, visual component, and feature pull request helps make AI-native learning workflows more reliable and open.

## Ways to Contribute

- **Report bugs** using the [Bug Report template](.github/ISSUE_TEMPLATE/bug_report.yml).
- **Propose features or new discipline packs** using the [Feature Request template](.github/ISSUE_TEMPLATE/feature_request.yml).
- **Improve code, tests, or docs** via Pull Requests across:
  - `pipeline/` — Python ingestion adapters, lossless Markdown/ZIP merging, or regression tests.
  - `study-vault/.obsidian/plugins/study-workbench-bridge/` — Obsidian dashboard, companion UI, or video sync controls.
  - `study-video-studio/` — Remotion + GSAP motion primitives, discipline packs (`bio` / `math` / `psych` / new subjects), or audio-video validation gates.

## Development Setup

1. Fork the repository and create a topic branch from `main`:
   ```bash
   git checkout -b feat/your-feature-name
   ```
2. Ensure Node.js `>= 20` and Python `>= 3.10` are installed.
3. Install Python dependencies for pipeline & video tests:
   ```bash
   pip install -r pipeline/requirements.txt
   ```
4. If editing `study-video-studio/engine/`:
   ```bash
   cd study-video-studio/engine
   npm install
   ```

## Required Checks Before Opening a PR

Run all relevant checks locally before pushing:

```bash
# 1. Node.js regression tests & text-lesson validator
npm test

# 2. Python pipeline unit tests & video flow smoke tests
python -m unittest discover -s pipeline/tests -p "*_unit.py" -v
python pipeline/tests/video_flow.py

# 3. Remotion engine strict TypeScript typecheck (if touching study-video-studio/)
cd study-video-studio/engine && npm run gen:root && npm run typecheck
```

## Coding & Safety Guidelines

- **Portability first**: Never hardcode personal absolute paths (e.g., `C:\Users\...` or `/home/...`). Always use `pipeline/paths.py`, `pipeline/paths.mjs`, or environment variables.
- **Zero secrets in commits**: Never commit `.env`, `data.json`, cookies, API keys, or copyrighted textbook dumps.
- **Preserve user vault data**: Any change to `pipeline/receive.mjs` or vault importers must preserve existing user progress (`status`, `stage`, `blindspots`), handwritten notes, and companion Q&A logs, and must include regression coverage in `pipeline/tests/study_flow.mjs`.
- **Commit style**: Prefer [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `ci:`).

## Pull Request Process

1. Fill out the PR checklist in `.github/PULL_REQUEST_TEMPLATE.md`.
2. Verify all four GitHub Actions CI checks pass (`node-tests`, `python-tests`, `studio-typecheck`, `hygiene-check`).
3. Keep PRs focused and well-scoped so maintainers can review and merge quickly.
