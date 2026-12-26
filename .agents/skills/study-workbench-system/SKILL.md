---
name: study-workbench-system
description: >
  Personal AI Study Workbench（学习工作台 v4）全栈系统全景与架构运维总索引。
  涵盖五路资料分诊（study-ingest）、教学动画视频工厂（study-video-studio 双模本机串行/云端渲染桥 + motion-showreel 代码动效片）、
  外部视频直连与 video-triage 速读、统一纯文本讲义（study-text-lesson）、Obsidian 学习控制台（study-vault + 自研插件 study-workbench-bridge）
  以及右侧内嵌流式 AI 伴读 Agent（study-companion）的完整目录地图、Skill 分工、数据模型与避坑红线。
  触发词：「学习工作台架构」「学习系统有哪些功能」「怎么导入课程」「做教学视频流程」「修改 Obsidian 插件」「排查内嵌 Agent」「更新系统手册」「study-vault」「study-workbench-bridge」。
---

# Study Workbench System · 学习工作台 v4 全栈系统总索引

> **给未来智能体的 30 秒速览**：本 Skill 是 `d:\agent` 学习生态的**系统级架构总图**。具体执行细则按单一真源下放给各专职 Skill，本页只维护全局边界、目录地图、课程清单与运维避坑。
>
> **人类可视化活手册（含 Mermaid 图与演进日志）**：`study-vault/00_Dashboard/学习工作台系统全景手册.md`（结构性改动后须与本 Skill 同步更新）。

---

## 一、系统全局架构与 Skill 职责版图（v4.2）

```text
  [1. 入口与回流]              [2. 五路专职生产 Skill]                      [3. Obsidian 控制台与伴读]
  study-ingest                 ├─ Track 1: video-triage (15s 速读)         study-vault/
  AGENTS.md                    ├─ Track 2: import_external_video (直连)     ├─ _inbox/ (速读笔记)
  pipeline/intake.py           ├─ Track 3: study-text-lesson (纯文本课)     ├─ 01_Courses/ (双模视频/纯文本)
  pipeline/receive.mjs         ├─ Track 4: study-video-studio (学科动画)    ├─ 02_Concepts/ (原子概念卡)
                               │    └─ 底层语音: gsv-tts (纯净 TTS 引擎)    └─ study-workbench-bridge 插件
                               └─ Track 5: motion-showreel (软件/UI 演示)       └─ study-companion (侧边栏伴读)
```

| 专职 Skill | 唯一职责（单一真源） |
|---|---|
| `study-workbench-system` | 全局架构、插件/Vault 运维、课程登记、环境红线与回归测试 |
| `study-ingest` | `intake.py` 原始资料抽取 → 五路分诊 → `receive.mjs` 无损接包与质检 |
| `study-text-lesson` | **纯文本讲义唯一写作心法**（独立纯文本课 + 视频配套 `reading_note.md` 共用）与 `validate_text_course.mjs` |
| `study-video-studio` | **教学动画全流程主控**：整章拆解 → 讲义/台词 → Remotion 动画 → 拼图审片 → 本机串行 `batch_finalize.py` / 云端渲染桥 `cloud_render_bridge.py` → `import_v11_course.mjs`（新建或 `--append` 增量） |
| `motion-showreel` | 软件操作演示 / UI 动效 / 自由风格讲解片 → 通用 `import_showreel_course.mjs` 入库 |
| `gsv-tts` | 纯净本机 CPU 语音合成引擎（`svc.py` / `say.py` / `doctor.py`）；旧 V5.0 归档包兼容见其 `references/pipeline_lessons.md` |
| `video-triage` | 单条抖音 / B 站 / 本地视频 15 秒速判与精华速读 |
| `study-companion` | Obsidian 右侧伴读答疑、随堂自测、3 分钟收尾与盲点变式抽考（插件截读前 3500 字） |

---

## 二、核心设计原则（改动系统前必须遵守）

1. **轻量反焦虑、零债务闭环**：禁止五级提示阶梯、禁止四项打分表、禁止强制每日费曼打卡；首页热身最多展示 2 条盲点，零红字超期负债。
2. **双轨课程分流（`kind` 字段）**：
   - `kind: knowledge`（知识理解课）：每集收尾最多提炼 `0–2` 条真盲点（`blindspots`），`practice_task: ""` 不攒作业。
   - `kind: skill`（技能实操课）：每课只留 `1` 个 5–15 分钟具体动手任务（`practice_task` / `practice_done`）。
3. **判分权归用户**：AI 负责提问、诊断与提炼，掌握状态（`todo | watching | practice | mastered`）由用户确认或在侧边栏一键判定。
4. **单源真相（Single Source of Truth）**：
   - 笔记不重复拷贝：章节概念卡用 `![[00_知识库/03_概念卡#标题]]` 内嵌；视频页通过 `📖 纯文本模式` ↔ `🎬 展开视频` 切换独立 `reading_note.md`。
   - 规范不重复拷贝：纯文本心法以 `study-text-lesson` 为主源，视频验收与出片复检以 `study-video-studio` + `core/docs/{00,08}` 为主源。
5. **极简插件克制**：除自研 `study-workbench-bridge` 外，仅维持最小社区插件集（`homepage`, `dataview`, `recent-files-obsidian`, `obsidian-excalidraw-plugin`）。
6. **密钥与隔离红线**：**绝不回显或打印任何密钥**（`study-workbench-bridge/data.json` `apiKey`、`study-local/.env`、`tools/bili-cookies.txt`）；`sync_from_local.py` 强制跳过 `pipeline/network-switch` 等非工作台本地目录并进行密钥审计。
7. **单一框架收敛红线**：工作台所有新功能、脚本、规范与课程必须在 `pipeline/`、`study-vault/`、`study-video-studio/`、`.agents/skills/` 四大现役域内演进，严禁写入历史冻结目录（`learning-lab/`、`learning-lab-v2/`、`knowledge-pipeline/`、`V11_子代理全流程总包_*`、`pipelines/`、根目录 `scripts/`、`_intake/`）。

---

## 三、五大子系统目录地图

### 子系统 1：教学视频双轨产线
- **轨道 A（学科原理主力 · `study-video-studio/`）**：由 `study-video-studio` Skill 统筹。共享 Core 14 核 + GSAP 3.15.1 + 3 套独立学科包（`bio` 奶油包豪斯 / `math` 暗黑 3b1b+KaTeX / `psych` 暖白期刊风）+ 2 棒合一产片 + 拼图审片 + **双模出片**（模式 A 纯本机单集 `local_gsv_finalize.py` / 批量串行 `batch_finalize.py`；模式 B 本机 `audio-only` 配音 + 云端渲染桥 `cloud_render_bridge.py`）+ `import_v11_course.mjs`（支持新建与 `--append` 增量发布）+ 双模云端 `.zip`（`dist/` 与 `dist/split/`）。
- **轨道 B（软件/UI 演示 · `motion-showreel`）**：由 `motion-showreel` Skill 制作 → 通用 `study-vault/_scripts/import_showreel_course.mjs`（支持 `--spec` JSON 清单、单课参数与 `--append`）入库。
- **底层语音引擎**：`.agents/skills/gsv-tts/`（本机 CPU 24 角色，必须单队列串行、超时 ≥ 300s）。

### 子系统 2：统一导入与回流管线（`pipeline/`）
- 云端总入口：`AGENTS.md` + `pipeline/specs/01..05.md`
- 统一抽取器：`pipeline/intake.py`（+ `adapters/`：PDF 扫描检测与可选 `marker` OCR / PPTX / DOCX / EPUB / Web / B 站·YouTube·抖音·MP4）
- 统一接包器：`pipeline/receive.mjs`（+ 驾驶舱 `📥 导入` 弹窗；先 `--dry-run` 预检，修改前自动备份原件至 `.workbench/backups/` 或 `.handoff/backups/`，默认无损合并已学进度与笔记，视频区同名异内容默认拦截需 `--overwrite`）
- 外部视频工具：`study-vault/_scripts/import_external_video.mjs`、`bili_fetch.py`、`tools/transcribe.py`

### 子系统 3：统一纯文本阅读讲义规范
- 唯一心法主源：`.agents/skills/study-text-lesson/SKILL.md`（独立纯文本课与 `study-video-studio` 配套 `01_文稿/reading_note.md` 共用）
- 模板与校验：`study-vault/_templates/text-lesson.md`、`study-vault/_scripts/validate_text_course.mjs`（`cssclasses: [study-reading]`、单课 `≤ 5,500` 字、双轨收束）

### 子系统 4：Obsidian 学习控制台与自研插件
- **Vault 根目录**：`study-vault/`（首页 `00_Dashboard/学习总览.md`）
- **自研插件**：`study-vault/.obsidian/plugins/study-workbench-bridge/`（`main.js` / `styles.css` / 私有 `data.json`；改 `main.js` 必跑 `node --check` 并在 Obsidian 重载）
- **核心模块**：`study-dashboard` 驾驶舱（续播主卡 / 2 分钟热身 / 三色课程卡 / 待实操 / 盲点 `[考我]` / 7 天脉搏 / `📥 导入`）、`study-video` 双模播放器（本地 MP4 + B 站登录态 `<webview>` 直连 + 一键 `⬇️ 转本地高清` + `🎙️ 生成字幕` + `📖 纯文本模式`）、划词浮窗（`💬 问 AI` / `🎨 画图讲` / `💡 举反例` / `📝 记批注`）。
- **运行态元数据（`.workbench/`）**：`live-context.json`、`playback.json`、`activity.json`、`frames/current.jpg`、`backups/`。

### 子系统 5：右侧内嵌流式 AI 伴读 Agent（`StudyCompanionView`）
- **伴读规范**：`.agents/skills/study-companion/SKILL.md`（启动自动截读前 3500 字）
- **时间轴读取**：优先读 `04_成片交付/final_manifest.json` 终版时间轴，缺失清单时回退 `02_导演与时间轴/timeline.json`；每镜总拍数含停顿，切镜边界跟随下一镜；`pendingVideo: true` 禁止入库。
- **流式防卡死 + Vibe 图解引擎（v4.1）**：原生 SSE 流式 + 60s 空闲超时 + 红色 `⏹ 停止` 解锁 + `🔌 立即测试`；内置分步 SVG 图解、费曼 `🔄 复述纠偏`、`📌 图解存入笔记`、`🌿 分叉追问` 与 `🗺️ 问答树`。
- **配置回退顺序**：`data.json` 优先，留空自动回退 `study-local/.env`。
- **6 个内置本地工具**：`read_local_file`、`list_local_dir`、`append_to_active_note`、`update_note_progress`、`save_lesson_closure`、`resolve_blindspot`。

---

## 四、高频运维命令速查

```powershell
# 1. 新建或增量导入 study-video-studio 课程（新版读取 final_manifest.json，勿传 --videos；增量加 --append）
node study-vault/_scripts/import_v11_course.mjs --course <id> --title "<课名>" --v11 "study-video-studio/workspace/<ChXX>" --accent <teal|amber|blue|rose> [--append] [--dry-run]

# 2. 导入 motion-showreel 课程（支持 --spec JSON 或单集参数，支持 --append）
node study-vault/_scripts/import_showreel_course.mjs --spec "<course-spec.json>" [--append] [--dry-run]

# 3. 导入外部 B 站 / YouTube 视频课（--online 为 3 秒免下载直连）
node study-vault/_scripts/import_external_video.mjs --course <id> --title "<课名>" --source "<URL>" --online --kind knowledge

# 4. 外部 Agent 读取当前 Obsidian 学习上下文
node study-vault/_scripts/read_study_context.mjs

# 5. 修改插件后必跑语法检查
node --check study-vault/.obsidian/plugins/study-workbench-bridge/main.js

# 6. 本机离线回归测试（临时目录运行，无需启动语音服务）
node pipeline/tests/study_flow.mjs
& .\GPT-SoVITS\venv\Scripts\python.exe -B -X utf8 pipeline/tests/video_flow.py
```

---

## 五、当前已上线课程清单（20 门，供查重与参考）

| 课程目录 (`01_Courses/`) | 标题 | 形态 | 类型 | 配色 | 来源管线 |
|---|---|---|:---:|:---:|---|
| `bio-ch04` | 细胞生物学 · Ch04 物质的跨膜运输 | video (7 集) | `knowledge` | `teal` | V11 动画 + GSV 配音 |
| `bio-ch11` | 细胞生物学 · Ch11 细胞信号转导（v2 低阻力版） | text (11 课) | `knowledge` | `teal` | PPT 精编纯文本 |
| `neuro-ch02` | 神经元膜的电学特性和静息电位 | video (4 集) | `knowledge` | `teal` | `study-video-studio` (`bio`) + 串行重渲 |
| `neuro-exam-20261223-text` | 神经生物学考前通学 · 上下册 | text (72 节+导航) | `knowledge` | `teal` | 双册 308 页全覆盖考前纯文本教材 |
| `neuro-exam-20261223-video` | 神经生物学考前通学 · 已出片视频 | video (70 集) | `knowledge` | `teal` | `study-video-studio` + `audio-only` 云端渲染桥 |
| `neuro-ppt-trial` | 神经生物学（上）· 三节试学 | video (3 集) | `knowledge` | `teal` | `study-video-studio` 试产样板 |
| `neuro-ltp-preview` / `neuro-nmda-preview` | 神经生物学试读（LTP / NMDA 镁阻塞） | video (各 1 集) | `knowledge` | `teal` | `study-video-studio` 单集试读样板 |
| `neurobiology-3e` | 神经生物学（第 3 版）· 寿天德 | text (11 课) | `knowledge` | `teal` | 教材精编纯文本 |
| `epigenetics-exam` | 表观遗传学零基础速通 · 期末开卷联动课 | text (10 课) | `knowledge` | `teal` | 期末速通纯文本 |
| `bioinformatics-exam` | 生物信息学考前速通 · 考点与上机操作 | text (13 课) | `skill` | `blue` | 期末考点与上机实操纯文本 |
| `cos-blender` | Cos 后期 Blender 速成三课 | video (3 集) | `skill` | `amber` | `motion-showreel` 代码动效片 |
| `math-calculus-3b1b` | 微积分的本质（3Blue1Brown） | video (11 集) | `knowledge` | `rose` | B 站混合（P01 本地 / P02–11 直连） |
| `mei-hua-yi-shu` | 梅花易数（7 课制） | text (7 课) | `skill` | `blue` | 纯文本精读样板 |
| `feishu-foreign-trade` | 飞书外贸实战上手（7 课） | text (7 课) | `skill` | `blue` | 官方文档精编实操课 |
| `ccn-8week-roadmap` | 零基础计算认知 8 周通关 | text (8 课+参考) | `skill` | `teal` | 学习地图重构 + 可运行脚本 |
| `motor-adaptation-foundations` | 零基础计算认知：运动适应双系统入门 | text (8 课) | `knowledge` | `teal` | Stage 1 基础速通版 |
| `motor-adaptation-advanced` | 计算认知进阶：运动适应双系统（硬核建模与复试版） | text (8 课) | `knowledge` | `amber` | Stage 2 硬核公式与复试版 |
| `ai-solo-trade` | AI 一人外贸零基础伴读课（12 课） | text (12 课) | `knowledge` | `amber` | Stage 1 外贸原理伴读 + 工具说明 |
| `ai-solo-trade-s2` | AI 一人外贸实战排雷课 · 第二季（7 课） | text (7 课) | `knowledge` | `teal` | Stage 2 实战排雷升级课 |

---

## 六、Windows 本机工具链与必避深坑

- **Python 解释器统一约定**：
  - 视频合片 / PyAV / Pillow / 拼图 / 云桥脚本：固定使用 `.\GPT-SoVITS\venv\Scripts\python.exe`（已装 `av` 与 `Pillow`）；
  - 扫描 PDF OCR：`pipeline/.venv`（按需由 `intake.py` 自动探测）；
  - 通用脚本：按 `pipeline/paths.*` 相对解析，避免新写死个人用户绝对路径。
- **ffmpeg 沙盒陷阱**：`tools/ffmpeg.exe` 在 Obsidian 桌面进程正常，但在部分 Agent 沙盒终端可能报 `0xC0000142`——终端脚本做封装/抽帧优先用 Python `av`（PyAV）。
- **PowerShell 细节**：本机未装 `rg`；传内联脚本用单引号 here-string `@'...'@ | node`；子进程传 `PYTHONUTF8=1` 与 `PYTHONIOENCODING=utf-8`。
- **Electron `<webview>` 布局陷阱**：`.swb-webview` 保持 `position: absolute; inset: 0; display: inline-flex; width: 100%; height: 100%;`，防高度塌陷为 150px。

---

## 七、演进日志（维护协议：结构性变更同步更新本页与 `学习工作台系统全景手册.md`）

- **2026-12-01 (v3.3–3.4)**：建立多学科 `study-video-studio`（`bio`/`math`/`psych`）、`study-text-lesson` Skill 与 `validate_text_course.mjs`；补齐 `motor-adaptation` 基础/进阶 16 课。
- **2026-12-02 (v3.5)**：`study-video-studio` 升级去 AI 卡片味电影化架构（GSAP 3.15 + 14 核 + 双模 `dist`/`dist/split` 云端包）。
- **2026-12-03 (v4.0)**：合并「原始资料抽取 `intake.py` → `AGENTS.md` 分诊 → `receive.mjs` 无损落盘 → GitHub 双向同步」全栈闭环。
- **2026-12-05 (v4.1)**：将 `vibe-learning` 分步 SVG 图解、费曼复述纠偏与树状分叉追问原生融入 Obsidian 右侧伴读面板。
- **2026-12-14**：上线 `ai-solo-trade-s2`（7 课）与 `bio-ch11`、`neuro-ch02` 等多门生物/神经课程。
- **2026-12-23**：完成神经生物学上下册 308 页全量考前课程（`neuro-exam-20261223-text` + `neuro-exam-20261223-video` 70 集），实战验证 `audio-only` 本机配音 + 云端并行渲染桥方案。
- **2026-12-24 (v4.2)**：全链路 Skill 与视频产线大整理——① 新增专属主控 Skill `study-video-studio`，剥离 `gsv-tts` 与 `study-companion` 越界职责，清除重复粘贴的规范与过时 `--videos` 命令；② `AGENTS.md` 与 `study-ingest` 升级为五路分诊（纳入 Track 5 `motion-showreel` + 通用参数化 `import_showreel_course.mjs`）；③ 扶正官方批量串行脚本 `batch_finalize.py`、本机配音/云端渲染桥 `cloud_render_bridge.py` 以及 `import_v11_course.mjs --append` 增量发布模式；④ `sync_from_local.py` 硬排除 `pipeline/network-switch` 防泄露，移除全局重复 `motion-showreel`，重打全部云端包并通过全量回归测试。
