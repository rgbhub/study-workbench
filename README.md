# Study Workbench

[![CI](https://github.com/rgbhub/study-workbench/actions/workflows/ci.yml/badge.svg)](https://github.com/rgbhub/study-workbench/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/rgbhub/study-workbench)](https://github.com/rgbhub/study-workbench/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js >= 20](https://img.shields.io/badge/Node.js-%3E%3D20-339933.svg)](package.json)
[![Python >= 3.10](https://img.shields.io/badge/Python-%3E%3D3.10-3776AB.svg)](pipeline/requirements.txt)
[![Obsidian Plugin](https://img.shields.io/badge/Obsidian-BRAT%20Ready-7C3AED.svg)](manifest.json)

[English](README.md) | [简体中文](README.zh-CN.md)

**Study Workbench** is an open-source, `AGENTS.md`-driven learning engineering platform that connects **multi-format raw content ingestion**, **agentic 5-track curriculum authoring**, **lossless Obsidian knowledge management**, and a **programmatic Remotion + GSAP educational animation studio**.

Built for developers, researchers, and self-learners who want AI coding agents (Codex, Claude Code, Gemini, etc.) to turn dense textbooks, papers, slide decks, web articles, and lecture videos into structured, verifiable, version-controlled study systems — without ever overwriting personal notes or learning progress.

---

## Architecture Overview

```mermaid
flowchart LR
    A["Raw Sources<br/>PDF / PPTX / DOCX / EPUB<br/>Web URL / Video / MP4"] --> B["pipeline/intake.py<br/>Extraction + Scan Detect<br/>+ Keyframes + Whisper"]
    B --> C["AGENTS.md Router<br/>5-Track Triage"]
    C --> T1["Track 1: Video Triage<br/>15s Digest (_inbox)"]
    C --> T2["Track 2: External Video<br/>Direct Course Link"]
    C --> T3["Track 3: Text & Concepts<br/><=5500-char Lessons + Cards"]
    C --> T4["Track 4: Study Video Studio<br/>Remotion + GSAP + TTS"]
    C --> T5["Track 5: Motion Showreel<br/>Code-driven UI / Tool Demos"]
    T1 & T2 & T3 & T4 & T5 --> D["pipeline/receive.mjs<br/>Lossless Merge + Backups<br/>+ Conflict Preflight"]
    D --> E["Obsidian Vault +<br/>study-workbench-bridge<br/>Dashboard & Streaming AI Companion"]
```

---

## Visual Showcase — Study Video Studio Renders

Every episode in `study-video-studio/` is rendered deterministically from strict TypeScript (Remotion 4 + React 18 + GSAP 3.15 + KaTeX) and audited via automated 3-column contact sheets (`render_contact_sheet.py`) before final audio muxing:

### Dark-Board Mathematics & Dynamical Systems Pack (`Math-Demo-E01`)
![Math Demo Contact Sheet](docs/assets/math-demo-contact-sheet.png)

### Editorial Cognitive Neuroscience & Psychology Pack (`Psych-Demo-E01`)
![Psych Demo Contact Sheet](docs/assets/psych-demo-contact-sheet.png)

---

## Key Capabilities

### 1. Unified Multi-Format Ingestion (`pipeline/`)
- **Document & Web Extraction**: Extracts clean Markdown (`source.md`) and manifests from PDF (with scanned-page detection & optional OCR), PPTX, DOCX, EPUB, and web articles (`pipeline/adapters/doc_extract.py`, `web_extract.py`).
- **Media & Offline Transcription**: Fetches video metadata/subtitles and runs offline Whisper transcription (`pipeline/adapters/media_fetch.py`, `tools/transcribe.py`).
- **Lossless Knowledge Vault Receiver (`pipeline/receive.mjs` & `receive_zip.py`)**:
  - Ingests `.zip` archives, directories, or `===WB_FILE: ... ===` multi-file handoff streams from any cloud or local AI agent.
  - **Preserves user state**: Never overwrites user progress (`status`, `stage`, `blindspots`), handwritten notes, or AI companion Q&A logs during course updates.
  - **Safety guarantees**: Atomic conflict preflight, Zip-Slip path-traversal rejection, automatic `.bak` backups, and idempotent re-runs.

### 2. Custom Obsidian Plugin (`study-vault/.obsidian/plugins/study-workbench-bridge/`)
- **Interactive Learning Dashboard**: Renders course progress, mastery stages, active blindspots, and hands-on practice tasks directly inside Obsidian (`study-dashboard` code block).
- **Dual-Mode Handoff Importer**: Import agent-generated lessons or `.zip` packages straight from the dashboard UI with dry-run preview.
- **Streaming AI Study Companion**: Context-aware sidebar assistant bound to the active lesson (optimized for a 5,500-character authoring limit / 6,000-character context window) with live video playback synchronization (`.workbench/live-context.json`), keyboard playback controls, and clickable timestamp navigation.

### 3. Programmatic Multi-Discipline Video Studio (`study-video-studio/`)
- **Remotion 4 + React 18 + GSAP 3.15 + KaTeX**: Frameless, publication-grade educational motion graphics engine written in strict TypeScript (`strict: true`).
- **Three Discipline Visual Packs**:
  - `bio` — Bauhaus cellular & molecular biology stage + 35+ reusable scientific SVG assets (`Bio-Demo-E01`)
  - `math` — Dark-board 3b1b-inspired mathematics & dynamical systems components (`CoordinatePlane`, `PhasePortrait`, `FormulaBlock`, `EnergyLandscape`, `Math-Demo-E01`)
  - `psych` — Editorial journal aesthetic for cognitive neuroscience (`BrainSchematic`, `SignalTrace`, `RDMHeatmap`, `DDMAccumulator`, `Psych-Demo-E01`)
- **Automated Quality & Integrity Gates**:
  - `validate_episode.py` — Verifies spoken-to-subtitle numeric/sign parity, domain term alignment, and script-to-timeline ordering.
  - `local_gsv_finalize.py` & `batch_finalize.py` — Elastic frame-time alignment, WAV integrity validation, PyAV H.264+48kHz muxing, and SHA-256 `final_manifest.json` verification.
  - `cloud_render_bridge.py` — Hybrid local-TTS / cloud-render pack-and-accept workflow with tamper-proof SHA-256 verification.
  - `render_contact_sheet.py` — Extracts peak frames per shot into a 3-column contact sheet PNG for rapid visual review.

### 4. Agent-Native Architecture (`AGENTS.md`, `CLAUDE.md`, `.agents/skills/`)
- Ships with structured specifications (`pipeline/specs/01–05`) and modular agent skills (`study-ingest`, `study-text-lesson`, `study-video-studio`, `study-companion`, `video-triage`, `gsv-tts`) so coding agents like **OpenAI Codex** can operate the entire pipeline deterministically.

---

## Repository Structure

```text
study-workbench/
├── AGENTS.md / CLAUDE.md              # Unified agent router & 5-track triage protocol
├── package.json                       # Top-level CLI & test scripts
├── pipeline/                          # Ingestion, handoff merging, specs & test suites
│   ├── intake.py                      # Multi-format source preprocessor
│   ├── receive.mjs / receive_zip.py   # Lossless vault merger & zip-safety validator
│   ├── paths.py / paths.mjs           # Cross-platform relative path resolvers
│   ├── adapters/                      # doc_extract, web_extract, media_fetch, concept_cards
│   ├── specs/                         # 5-track processing specifications
│   └── tests/                         # Node.js & Python regression/unit test suites
├── study-vault/                       # Obsidian template vault & self-built plugin
│   ├── 00_Dashboard/                  # Dashboard note & architecture manual
│   ├── 01_Courses/getting-started-demo/ # Ready-to-run sample course
│   ├── 02_Concepts/                   # Atomic cross-course concept cards & index
│   ├── _scripts/                      # Course validators & video/showreel importers
│   ├── _templates/                    # Markdown lesson & episode templates
│   └── .obsidian/plugins/study-workbench-bridge/  # Custom Obsidian plugin source
├── study-video-studio/                # Programmatic Remotion + GSAP animation engine
│   ├── core/docs/                     # Scripting, layout & anti-slop visual guidelines
│   ├── packs/{bio,math,psych}/        # Discipline visual rules & homophone parity maps
│   ├── scripts/                       # Cloud bundle packager
│   └── engine/                        # Strict TypeScript Remotion project + 3 demo episodes
├── .agents/skills/                    # Modular Agent Skills for autonomous workflows
├── tools/transcribe.py                # Offline faster-whisper transcription tool
└── sync_from_local.py                 # Two-way sanitized sync & safe rollback utility
```

---

## Quick Start

### Prerequisites
- **Node.js** `>= 20.0`
- **Python** `>= 3.10`
- **Obsidian** `>= 1.4` (optional, for interactive vault & plugin UI)

### 1. Clone & Verify the Toolchain

```bash
git clone https://github.com/rgbhub/study-workbench.git
cd study-workbench

# Run the Node.js regression suite & lesson validator
npm test
```

### 2. Install Python Pipeline Dependencies

```bash
pip install -r pipeline/requirements.txt

# Run Python unit & video pipeline tests
python -m unittest discover -s pipeline/tests -p "*_unit.py" -v
python pipeline/tests/video_flow.py
```

### 3. Extract a Source Document or Video

```bash
python pipeline/intake.py path/to/paper.pdf
python pipeline/intake.py "https://example.com/article"
```

### 4. Merge Agent Outputs Losslessly into the Vault

```bash
# Dry-run preflight first
node pipeline/receive.mjs --input handoff.zip --dry-run

# Apply lossless merge (preserves user notes & progress)
node pipeline/receive.mjs --input handoff.zip
```

### 5. Launch the Remotion Video Studio Engine

```bash
cd study-video-studio/engine
npm install
npm run gen:root
npm run typecheck
npm run studio
```

### 6. Install the Obsidian Plugin (BRAT or Demo Vault)

**Option A — One-Click Install in Any Existing Vault via [BRAT](https://github.com/TfTHacker/obsidian42-brat)**:
1. Install and enable the **BRAT** community plugin in Obsidian.
2. Open **BRAT → Add Beta Plugin** and enter: `https://github.com/rgbhub/study-workbench`
3. Enable **Study Workbench Bridge**, configure your OpenAI-compatible API endpoint/key in plugin settings, and embed a `study-dashboard` code block on your dashboard note.

**Option B — Try the Pre-Configured Demo Vault**:
1. Open `study-vault/` as a vault in Obsidian and enable community plugins.
2. Copy `study-vault/.obsidian/plugins/study-workbench-bridge/data.example.json` to `data.json` and configure any OpenAI-compatible API endpoint and key.
3. Open `00_Dashboard/学习总览.md` to view the dashboard and try the sample course under `01_Courses/getting-started-demo/`.

---

## Testing & Continuous Integration

Every push and pull request is verified across **Linux, Windows, and macOS** by [GitHub Actions](.github/workflows/ci.yml):

| Job | Platforms | What It Validates |
|---|---|---|
| **Node.js Regression & Validator** | Ubuntu, Windows, macOS | Plugin keyboard controls, subtitle timeline boundaries, lossless merge & backups, incremental importers, lesson validator (`npm test`) |
| **Python Pipeline & Video Studio** | Ubuntu, Windows | Path resolution, Zip-Slip security, UTF-8/GB18030 extraction, TTS text guard, concept cards, WAV integrity, PyAV muxing, SHA-256 cloud bridge |
| **Video Studio TypeScript Check** | Ubuntu | Strict TypeScript (`tsc --noEmit`) across all engine primitives, discipline packs, and demo episodes |
| **Security, Manifest & Hygiene Gate** | Ubuntu | Verifies root/plugin `manifest.json` & `versions.json` parity and guarantees zero leaked API keys, tokens, `.env`, or local configs |

---

## Contributing & Security

- Contributions, bug reports, and pull requests are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md).
- To report a security vulnerability (such as Zip-Slip traversal, plugin XSS, or command injection), please follow [SECURITY.md](SECURITY.md).
- See [CHANGELOG.md](CHANGELOG.md) for release history (`v3.5` → `v4.2.0`).

## License

Released under the [MIT License](LICENSE) © 2026 Zengbo Ren.
