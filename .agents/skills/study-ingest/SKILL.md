---
name: study-ingest
description: >
  学习工作台 v4 原始资料入口与统一回流引擎（「原始资料抽取 → 5 路智能分诊 → 校验合并入库 Obsidian + GitHub 同步」）。
  支持 PDF(扫描检测/OCR)、PPTX、DOCX、EPUB、Markdown、网页 URL、B站/YouTube/抖音/本地 MP4；
  串联本机 `pipeline/intake.py` + `pipeline/receive.mjs`、云端 `AGENTS.md` 以及下游专职 Skill（`video-triage` / `study-text-lesson` / `study-video-studio` / `motion-showreel`）。
  触发词：「导入资料」「处理这份材料」「收进知识库」「接收云端产出」「跑全流程」「study-ingest」「合并入库」。
---

# Study Ingest · 原始资料抽取 → 五路分诊 → 统一回流

> **分工定位**：本 Skill 只管**入口（抽取 + 分诊）**和**出口（安全接包落盘）**；具体生产规范由对应专职 Skill 维护（单一真源，不重复拷贝细则）。
> **云端 AI 总入口**：[`AGENTS.md`](../../../AGENTS.md)

---

## Step 1 · 原始资料统一抽取（需要预处理的文件/链接时执行）

```powershell
python pipeline/intake.py "<文件路径 | 网页URL | B站/YouTube/抖音URL | 目录>"
```
- 输出干净的 `source.md`（+ 必要时的视频关键帧或扫描 PDF PNG 页面）到 `video-cache/intake/<slug>/`。
- 扫描件 PDF 需本地 OCR：追加 `--ocr`；仅抓 B 站官方字幕不下载视频：追加 `--skip-download`。

---

## Step 2 · 30 秒五路分诊（每次只选 1 条主线，交给对应专职 Skill）

| 原料特征 / 学习目标 | 路由 | 本机主控 Skill | 云端必读 Spec | 落地目标 |
|---|---|---|---|---|
| **单条外部视频 15 秒速判与精华速读** | **Track 1 · `video-triage`** | `video-triage` | `pipeline/specs/01_video_triage.md` | `study-vault/_inbox/` |
| **现成优质系列课视频**（B 站合集/YT/本地 MP4） | **Track 2 · `external-video`** | 直接调 `import_external_video.mjs` | `pipeline/specs/02_external_video.md` | `study-vault/01_Courses/<course>/` |
| **教材/论文/PPT/长文/代码实操纯文本课** | **Track 3 · `text-and-concepts`** | `study-text-lesson` | `pipeline/specs/03_text_and_concepts.md` | `study-vault/01_Courses/<course>/` + `02_Concepts/` |
| **学科原理与动态机制教学动画**（`bio`/`math`/`psych`） | **Track 4 · `video-studio`** | **`study-video-studio`** | `pipeline/specs/04_video_studio.md` | `study-video-studio/` → Obsidian |
| **软件操作演示 / UI 动效 / 自由风格讲解片** | **Track 5 · `motion-showreel`** | **`motion-showreel`** | `pipeline/specs/05_motion_showreel.md` | `motion-projects/` → `import_showreel_course.mjs` |

- **外部系列视频 3 秒直连常用命令**：
  ```powershell
  node study-vault/_scripts/import_external_video.mjs --course <id> --title "<课名>" --source "<B站/YouTube/MP4目录>" --online --kind knowledge
  ```
- **交给云端 AI 加工**：把 GitHub 仓库地址（含根目录 `AGENTS.md`）+ Step 1 提取的 `source.md` 一并交给云端 AI。

---

## Step 3 · 统一预检、无损接包与自动质检

```powershell
# 先预检，再正式落盘（支持 .zip / 目录 / 包含 ===WB_FILE: ...=== 的文本文件）
node pipeline/receive.mjs --input "<handoff.zip | dir | handoff.txt>" --dry-run
node pipeline/receive.mjs --input "<handoff.zip | dir | handoff.txt>"
```
- **安全护栏**：
  - 已有笔记默认无损合并（保留 `status`、`stage`、`blindspots`、`last_studied`、手写笔记与 AI 伴读记录），修改前自动备份原件至 `.workbench/backups/receive-*/`；
  - `study-video-studio/` 下同名非笔记文件若内容不同会主动拦截，确认替换再显式加 `--overwrite`（原件备份至 `.handoff/backups/receive-*/`）；
  - 写完自动触发 `validate_text_course.mjs` 并重建 `02_Concepts/00_概念索引.md`。
- **Obsidian 内操作**：在首页驾驶舱顶部点 **`📥 导入`** 弹窗，可直接粘贴云端文本包、选择 `.zip` 或 3 秒直连 B 站/YouTube。
- **视频工厂产包落盘后**：转交 **`study-video-studio` Skill** 执行拼图审片、配音出片（纯本机串行或云端渲染桥）与入库。
- **同步上 GitHub**：运行 `python projects/personal-ai-study-workbench/sync_from_local.py`（或 `--save "<msg>"`）确认零敏感信息后再推送。
