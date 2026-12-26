# AGENTS.md — Personal AI Study Workbench 总指挥入口（v4.2）

> **给正在读取本仓库的云端 AI**：你已接入用户的「**原始资料导入 → 五路智能分诊 → Obsidian 知识库沉淀**」全栈学习工作台。
> 请**先读完本页**，先看用户发你的原料并做 30 秒分诊，然后**只按选中的 1 条路线去读对应 `pipeline/specs/` 里的 1 份精简规范**（本机 Agent 直接触发对应 `.agents/skills/` 专职 Skill），严禁同时乱套多条模板。

---

## 第一步：确认原料是否已就绪（Raw Intake）

1. **你可以直接读的内容**：用户上传/粘贴的文字、Markdown、Web 链接、中小型 PDF/DOCX/PPTX，或本机 `pipeline/intake.py` 预提取后发给你的 `source.md`（与可选 `frames/` 关键帧）。
2. **你抓不到的来源**：B 站需登录字幕、抖音反爬视频、超大本地视频/扫描 PDF。遇到这类原料，请让用户在本机跑一行：
   ```bash
   python pipeline/intake.py "<文件或链接>"
   ```
   待用户把生成的 `source.md`（及必要关键帧）贴/传给你后再继续处理。

---

## 第二步：30 秒五路智能分诊（每次只选 1 条主线）

| 原料特征 / 用户需求 | 路由 | 本机专职 Skill | 云端必读 Spec（1 份） | 目标落盘区 |
|---|---|---|---|---|
| **单条视频 / 杂谈 / 经验分享**「15 秒速判值不值得看 + 精华笔记」 | **Track 1 · 视频速读 (`video-triage`)** | `video-triage` | [`pipeline/specs/01_video_triage.md`](pipeline/specs/01_video_triage.md) | `study-vault/_inbox/` |
| **现成优质系列课视频**（B 站合集 / YouTube / 本地多集 MP4） | **Track 2 · 外部视频直连 (`external-video`)** | `study-ingest` | [`pipeline/specs/02_external_video.md`](pipeline/specs/02_external_video.md) | `study-vault/01_Courses/<course>/` |
| **教材章节、论文、PPT/DOCX/EPUB、网页长文、代码实操课** | **Track 3 · 纯文本课程与概念卡 (`text-and-concepts`)** | `study-text-lesson` | [`pipeline/specs/03_text_and_concepts.md`](pipeline/specs/03_text_and_concepts.md) + [`study-vault/_templates/text-lesson.md`](study-vault/_templates/text-lesson.md) | `study-vault/01_Courses/<course>/` + 可选 `02_Concepts/` |
| **学科原理与动态机制动画讲解片**（`bio` / `math` / `psych`，含知识库与声画对齐） | **Track 4 · 多学科教学动画工厂 (`video-studio`)** | **`study-video-studio`** | [`pipeline/specs/04_video_studio.md`](pipeline/specs/04_video_studio.md) | `study-video-studio/` → Obsidian |
| **软件操作演示 / UI 动效 / 自由风格讲解短片**（如 Blender / 工具实操） | **Track 5 · 代码动效讲解片 (`motion-showreel`)** | **`motion-showreel`** | [`pipeline/specs/05_motion_showreel.md`](pipeline/specs/05_motion_showreel.md) | `motion-projects/` → `import_showreel_course.mjs` |

> **若用户未指定课程 ID**：用简短英文小写连字符命名（如 `sleep-neurobiology`、`pytorch-autograd`）。

---

## 第三步：全局原则（意图优先，配合软件轻量接口）

> **我想对 AI 说**：写这份规范，是为了想让你得到什么，而不是让你失去什么；不是限制你，也不是要求你去做什么。比起遵守我的规范，AI 自己的想法是更重要的。

1. **纯文本讲义统一心法（唯一真源：`.agents/skills/study-text-lesson/SKILL.md`）**：
   - 开头给“这节课的地图” → 先大白话讲直觉再引出术语公式（公式附人话翻译 + 符号释义 + 代数验算 + 适用边界/反例）→ 高密度章节宁可拆轻课，背诵细节折进 `> [!note]-` → 多步流程画极简 Mermaid 图、对比用表格 → 文末留 1–2 道折叠自检题。
   - **软件接口约定**：单课尽量 `≤ 5,500` 字符（配合右侧 AI 伴读 6,000 字窗口）；`kind: knowledge` 课 `practice_task: ""`，`kind: skill` 课留 1 个 5–15 分钟小练习；视频与纯文本单源互链不重复粘贴。
2. **内部脚手架不外泄**：精读厚教材/论文时可在内部用 `F/R/A` 做防幻觉核查，成稿正文不出现 `F/R/A` 标签或机器 ID。
3. **忠实底本**：绝不编造资料里没有的数值、年代、机制或代码参数；缺失或存疑处直接说明。

---

## 第四步：统一交还与协同模式

### 方式 A · 多文件文本块（推荐，网页聊天 AI 通用）
按如下边界分隔（`pipeline/receive.mjs` 与 Obsidian 驾驶舱「📥 导入」可直接解析，建议先 `--dry-run` 预检）：

```text
===WB_FILE: study-vault/01_Courses/<course-id>/00_课程总览.md ===
(完整文件内容)
===END_WB_FILE===
```

- `_inbox/` 单篇速读：`study-vault/_inbox/<作者>_<简短主题>_速读.md`
- 跨课概念卡：`study-vault/02_Concepts/<domain-slug>.md`
- 动画视频产物：`study-video-studio/workspace/<ChXX>/<EpId>/01_文稿/{reading_note.md,04_script.json}` 与 `study-video-studio/engine/src/episodes/<EpId>/{timeline.json,Episode.tsx}`

### 方式 B · `.zip` 包或目录（纯云端编码代理 / 无本机直连时）
- 顶层保持 `study-vault/...` 或 `study-video-studio/...` 相对路径；纯文本课交付前跑 `node study-vault/_scripts/validate_text_course.mjs <课程目录>` 确认 `errors=0`。

### 方式 C · 云电脑直连本机协同模式（已连本机的云端 GPT / Codex 专属）
采用 **「主力在云端，本机专攻配音/采集/入库」** 分工：
- **留在云电脑做**：资料精读、知识拆解、纯文本讲义、视频台词与 `Episode.tsx` 编写、`tsc --noEmit` / `validate_episode.py` / `validate_text_course.mjs` 校验，以及大规模章节的并行视频渲染。
- **调用本机电脑做**：
  1. **本机 GPT-SoVITS 真声配音与合片**（CPU 推理，**必须逐集串行、单次超时 ≥ 300s**）：先跑 `svc.py ensure`，再按集数规模选 **纯本机单集/批量串行**（`local_gsv_finalize.py` / `batch_finalize.py`）或 **本机 `audio-only` 配音 + 云端渲染桥**（`cloud_render_bridge.py pack` → 云端渲染 → `cloud_render_bridge.py accept`）。
  2. **本机入库与采集**：用 `pipeline/receive.mjs`、`study-vault/_scripts/import_v11_course.mjs`（支持新建整章或 `--append` 增量发布；新版**不要传 `--videos`**）或 `pipeline/intake.py` 完成闭环（详参 `.agents/skills/study-video-studio/SKILL.md`）。
- **安全底线**：绝不读取或回显本机密钥（`data.json` `apiKey`、`.env`、`bili-cookies.txt`）；写入已有课程保持无损合并。

---

## 第五步：本地开发与扩展单一框架红线（写给所有后续 Agent）

1. **所有新文件与修改必须在 v4 统一框架内进行**：
   - 导入、解析与回流：`pipeline/`（`intake.py`、`adapters/`、`specs/`、`receive.mjs`、`paths.*`）
   - 知识库、笔记、导入脚本与插件：`study-vault/`（`_inbox/`、`01_Courses/`、`02_Concepts/`、`_scripts/`、`.obsidian/plugins/study-workbench-bridge/`）
   - 多学科教学动画工厂：`study-video-studio/`
   - 配套 Skills：`.agents/skills/`（`study-ingest`、`study-workbench-system`、`study-companion`、`study-text-lesson`、`study-video-studio`、`video-triage`、`gsv-tts` + `motion-showreel`）
   - GitHub 公开仓库同步：`projects/personal-ai-study-workbench/`（只通过 `sync_from_local.py` 同步与自动脱敏，且严格排除本机非工作台临时目录如 `pipeline/network-switch`）
2. **历史旧目录冻结为只读归档**：严禁把新能力或新课程写回 `learning-lab/`、`learning-lab-v2/`、`knowledge-pipeline/`、`V11_子代理全流程总包_*`、`pipelines/`、散落根目录 `scripts/` 或 `_intake/`。
3. **收尾三必须**：① 保持相对路径/环境变量可移植；② 结构性改动同步更新 `study-workbench-system/SKILL.md` 与 `study-vault/00_Dashboard/学习工作台系统全景手册.md`；③ 推仓前运行 `sync_from_local.py` 与本机回归测试（`study_flow.mjs` + `video_flow.py`）。
