# Changelog

All notable changes to **Study Workbench** are documented in this file.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

## [4.2.1] - 2026-12-27

### Added
- **Visual Showcase in Documentation**: Added real rendered contact sheets (`Math-Demo-E01` and `Psych-Demo-E01`) under `docs/assets/` and embedded them in `README.md` and `README.zh-CN.md`.
- **Obsidian BRAT One-Click Plugin Support**: Added root `manifest.json`, `versions.json`, and an automated `.github/workflows/release.yml` workflow that attaches verified `main.js`, `manifest.json`, `styles.css`, and `SHA256SUMS.txt` assets to every tagged GitHub Release.
- **Cross-Platform CI Matrix**: Expanded `.github/workflows/ci.yml` to run Node.js regression tests across Ubuntu, Windows, and macOS, Python tests across Ubuntu and Windows, and manifest parity verification.
- **Expanded Python Unit Tests**: Added tests for multi-encoding document extraction (`doc_extract.py`) and scientific TTS symbol verbalization/clause splitting (`gsv_text_guard.py`).

### Changed
- Upgraded GitHub Actions workflow dependencies (`actions/checkout`, `actions/setup-node`, `actions/setup-python` to v7), Remotion `4.0.551`, and `ebooklib >= 0.21` via reviewed Dependabot PRs.

## [4.2.0] - 2026-12-27

### Added
- **Open-Source Public Release Infrastructure**: Added MIT `LICENSE`, English-first `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, Issue/PR templates, Dependabot config, and a 4-job GitHub Actions CI workflow.
- **Batch TTS Finalizer & Cloud Render Bridge**: Added `study-video-studio/engine/scripts/batch_finalize.py` for serial chapter finalization with script-hash invalidation, and `cloud_render_bridge.py` for SHA-256 verified local-audio / cloud-render roundtrips.
- **Track 5 Motion Showreel Pipeline**: Added `pipeline/specs/05_motion_showreel.md` and `study-vault/_scripts/import_showreel_course.mjs` supporting `--spec` and lossless `--append` incremental publishing.
- **Automated Regression & Unit Test Suites**: Added `pipeline/tests/study_flow.mjs`, `pipeline/tests/video_flow.py`, and `pipeline/tests/pipeline_unit.py` covering plugin keyboard controls, timeline indexing, lossless note merging, Zip-Slip security, audio-subtitle parity, PyAV H.264 muxing, and cloud bridge verification.
- **Self-Contained Demo Vault**: Added `study-vault/01_Courses/getting-started-demo/` and `study-vault/02_Concepts/active-recall.md` so contributors can run `npm test` and open the Obsidian demo vault immediately.

### Fixed
- **TypeScript Build Regression**: Fixed `.gitignore` rule (`*token*`) that previously excluded `study-video-studio/engine/src/stage/ThemeTokenContext.tsx`, restoring clean strict TypeScript compilation (`tsc --noEmit`).
- **Cross-Platform Portability**: Scrubbed hardcoded local Windows binary paths from `render_contact_sheet.py`, documentation, and agent skills.

## [4.1.0] - 2026-12-15

### Added
- Hybrid cloud-agent to local-host collaboration workflow for local GPT-SoVITS TTS voice synthesis, video finalization, and incremental Obsidian course publishing.
- One-click GitHub pull button in the Obsidian `study-workbench-bridge` plugin with diff-scoped safe `--pull` synchronization.
- Automated two-way sync guards (`sync_from_local.py`) with `--history` and `--restore` rollback backups.

### Fixed
- Hardened video validator, ZIP extraction safety checks, and `__pycache__`/`.pyc` exclusions during two-way sync.

## [4.0.0] - 2026-12-03

### Added
- Unified `pipeline/` architecture merging raw intake (`intake.py`), multi-track cloud AI routing (`AGENTS.md`), lossless handoff receiver (`receive.mjs`), cross-course atomic concepts (`02_Concepts/`), and the Obsidian dashboard import modal.
- Unified pure-text lesson reading specification (`<= 5500` chars) with automated validation (`validate_text_course.mjs`).
- Multi-discipline Study Video Studio (`bio`, `math`, `psych`) powered by Remotion 4, React 18, GSAP 3.15, and KaTeX.

## [3.5.0] - 2026-12-03

### Added
- Initial consolidated release combining the Obsidian study console, Remotion + GSAP educational video engine, modular agent skills, and offline transcription tools.
