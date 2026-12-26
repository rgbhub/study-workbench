---
name: study-video-studio
description: >
  学习工作台 v4 多学科教学动画视频工厂全流程 Skill（从原始资料到成片与 Obsidian 入库的唯一主控入口）。
  覆盖：视频路线分流（study-video-studio 原理动画 vs motion-showreel 软件/UI 动效 vs 外部视频直连）、
  整章拆解与分集策划、配套纯文本讲义 reading_note.md、声字同源编剧 04_script.json、导演动画合一 Episode.tsx、
  拼图审片、本机 GPT-SoVITS 真声配音出片（双模式：纯本机单集/批量串行 batch_finalize.py + 本机 audio-only 配音与云端渲染桥 cloud_render_bridge.py），
  以及整章新建或 --append 增量入库 Obsidian。
  触发词：「做教学视频」「把资料做成视频」「做动画课」「study-video-studio」「给视频包配音出片」「批量出片」「云端渲染桥」「视频入库 Obsidian」「V11 出片」。
---

# Study Video Studio · 教学视频全流程生产 Skill（唯一主控）

> **职责边界**：本 Skill 是学习工作台「原始资料 → 教学动画视频 → Obsidian 入库」的**唯一流程总管**。
> - **底层配音引擎**：调用 `.agents/skills/gsv-tts/`（`svc.py` / `say.py`），本机 CPU 推理必须严格串行、超时 ≥ 300s。
> - **纯文本讲义心法**：唯一真源见 `.agents/skills/study-text-lesson/SKILL.md`。
> - **系统全局架构**：见 `.agents/skills/study-workbench-system/SKILL.md`。

---

## 一、先做 10 秒视频路线分流（不走错产线）

| 你要做什么学习视频 | 走哪条产线 | 入口与入库工具 |
|---|---|---|
| **学科原理 / 机制演化 / 公式几何 / 脑神经通路**（生化 `bio`、数理 `math`、心理认知 `psych`） | **本 Skill (`study-video-studio`)** | `study-video-studio/` → `import_v11_course.mjs` |
| **软件操作演示 / UI 界面动效 / 自由风格讲解短片**（如 Blender / 工具演示） | **`motion-showreel` Skill** | `.agents/skills/motion-showreel/` → `import_showreel_course.mjs --course <id> ...` |
| **已有现成优质系列课**（B 站合集 / YouTube / 本地多集 MP4） | **外部视频直连（Track 2）** | `study-vault/_scripts/import_external_video.mjs --online` |
| **单条抖音 / B 站视频 15 秒速判与速读** | **`video-triage` Skill** | 输出到 `study-vault/_inbox/`（或 `video-notes/`） |

---

## 二、阶段 0–2：从原始资料到可编译动画源码

### 阶段 0 · 原始资料抽取（如需预处理）
```powershell
python pipeline/intake.py "<PDF/PPTX/DOCX/URL/目录>"
```
产出 `video-cache/intake/<slug>/source.md`（扫描 PDF 自动导 PNG 帧，加 `--ocr` 触发本地 OCR）。

### 阶段 1 · 整章准备与人工拍板 ①（每章 1 次）
1. 锁定学科包 `pack`：`bio`（奶油包豪斯 `teal`）｜ `math`（暗黑 3b1b `rose`）｜ `psych`（暖白期刊 `blue`）。
2. 按需只读 `study-video-studio/core/docs/00_主控总指挥协议.md` 与 `01-03_知识拆解与概念卡规范.md`。
3. 落盘至 `study-video-studio/workspace/<ChXX>/`：
   - `00_整章知识库/{01_FRA原子清单,02_概念树,03_概念卡}.md`
   - `04_0_分集策划表.md`
4. **⏸ 停下等用户拍板集数与选题**。

### 阶段 2 · 单集三产物（讲义与台词解耦，导演动画合一）
1. **配套纯文本精读讲义**（可与棒 1 并行）：按 `study-text-lesson/SKILL.md` 心法（`core/docs/04_1_纯文本精读讲义规范.md` 速查）输出：
   `study-video-studio/workspace/<ChXX>/<EpId>/01_文稿/reading_note.md`（不写外层 YAML 和底部笔记框）。
2. **棒 1 · 声字同源编剧**：读 `core/docs/04_声字同源编剧规范.md` → 输出 `workspace/<ChXX>/<EpId>/01_文稿/04_script.json` → 跑门禁：
   ```powershell
   & .\GPT-SoVITS\venv\Scripts\python.exe -X utf8 study-video-studio/engine/scripts/validate_episode.py --stage script --pack <bio|math|psych> --file study-video-studio/workspace/<ChXX>/<EpId>/01_文稿/04_script.json
   ```
3. **棒 2 · 视觉导演兼 Remotion 动画师**：只读 `core/docs/05_通用积木点菜卡与反AI味宪法.md` + 对应 `packs/<pack>/docs/{05_创意美学与动画师指南,组件与版式速查}.md` + 标杆 `engine/src/episodes/<Demo>/Episode.tsx`：
   - 先写 10 行分镜草图 `workspace/<ChXX>/<EpId>/02_导演与时间轴/storyboard.md`；
   - 再写 `engine/src/episodes/<EpId>/{timeline.json,Episode.tsx}`；
   - 过 3 条硬门禁 + 拼图自审：
     ```powershell
     cd study-video-studio/engine
     & ..\..\GPT-SoVITS\venv\Scripts\python.exe -X utf8 scripts/gen_root.py
     npx tsc --noEmit
     & ..\..\GPT-SoVITS\venv\Scripts\python.exe -X utf8 scripts/validate_episode.py --stage code --pack <bio|math|psych> --episode <EpId>
     & ..\..\GPT-SoVITS\venv\Scripts\python.exe -X utf8 scripts/render_contact_sheet.py --episode <EpId>
     ```
   - 如内容来自云端交付包（`.zip` / 目录 / `===WB_FILE===`），先从工作台根目录执行预检再接包：
     ```powershell
     node pipeline/receive.mjs --input "<交付包>" --dry-run
     node pipeline/receive.mjs --input "<交付包>"
     ```
     *(同名非笔记文件内容不同默认拦截，确认替换再加 `--overwrite`，原件自动备份至 `.handoff/backups/receive-*/`。)*

---

## 三、阶段 3：本机真声配音与出片（双模式架构）

> **硬约束**：
> - 固定使用 `.\GPT-SoVITS\venv\Scripts\python.exe`（已装 PyAV + Pillow）；
> - 本机 GPT-SoVITS 跑在 **CPU** 上，**必须单队列严格串行**，命令超时 **≥ 300s**（整章批量设更长或放后台）；
> - 先从工作台根目录确保语音服务存活：`python .agents/skills/gsv-tts/scripts/svc.py ensure`。

### 模式 A · 纯本机单集 / 批量串行出片（中小章 1–10 集推荐）

- **单集出片**：
  ```powershell
  cd study-video-studio/engine
  & ..\..\GPT-SoVITS\venv\Scripts\python.exe -X utf8 scripts/local_gsv_finalize.py --chapter <ChXX> --episode <EpId> --pack <bio|math|psych> --preset ruanmei --speed 1.08 --render-mode rerender
  ```
- **多集批量串行队列（带进程锁、断点跳过已完成集、逐集日志与可选逐集校验）**：
  ```powershell
  cd study-video-studio/engine
  & ..\..\GPT-SoVITS\venv\Scripts\python.exe -X utf8 scripts/batch_finalize.py --chapter <ChXX> --pack <bio|math|psych> --episodes <Ep01,Ep02,...> --preset ruanmei --speed 1.08
  # 也可不传 --episodes，自动扫描 workspace/<ChXX>/ 下全部含 04_script.json 的集次按序串行出片
  ```
- **仅已有 120 BPM / 30 fps 无声预览 MP4 且台词未改**：可将 `--render-mode` 改为 `fast-remux`；只要源码、台词或镜头顺序变过，一律用 `rerender`。

### 模式 B · 本机 `audio-only` 配音 + 云端并行渲染桥（大规模 ≥ 10 集冲刺推荐）

当章节集数多（如 20–70 集考前通学），把本机 CPU 全部让给 GPT-SoVITS 串行配音，把重负载 Remotion 渲染卸载给云端机器并行跑，再经 SHA256 与流校验安全回流：

1. **本机打包（串行配音 + 声学校准 + 生成 `.cloud-in.zip`）**：
   ```powershell
   cd study-video-studio/engine
   & ..\..\GPT-SoVITS\venv\Scripts\python.exe -X utf8 scripts/cloud_render_bridge.py pack --chapter <ChXX> --pack <bio|math|psych> --episodes <Ep01,Ep02,...> --preset ruanmei --speed 1.08
   ```
   - 产物落于 `workspace/<ChXX>/_render_bridge/<EpId>.cloud-in.zip`（内含 `src/episodes/<EpId>/`、`public/audio/<EpId>_mix_48k.wav`、`bridge.json` 含全部 SHA256 与精确 `frames`/`seconds`）。
   - 支持单集或整章自动队列、进程互斥锁、已打包/已完成集自动跳过。
2. **云端并行渲染**：解包 `.cloud-in.zip` 到云端 `engine/`，渲染出 `<EpId>_<preset>_1080p30.mp4`，计算 `videoSha256` 写回 `bridge.json`，打包为 `<EpId>.cloud-out.zip`。
3. **本机验收回流（校验 SHA256 + 帧数 + 音画时长 + 生成 `final_manifest.json` + 清除 `pendingVideo`）**：
   ```powershell
   cd study-video-studio/engine
   & ..\..\GPT-SoVITS\venv\Scripts\python.exe -X utf8 scripts/cloud_render_bridge.py accept --chapter <ChXX> --pack <bio|math|psych> --zip "<EpId>.cloud-out.zip"
   # 或批量回流目录下所有待验收 .cloud-out.zip：
   & ..\..\GPT-SoVITS\venv\Scripts\python.exe -X utf8 scripts/cloud_render_bridge.py accept-all --chapter <ChXX> --pack <bio|math|psych>
   ```

---

## 四、阶段 4：入库 Obsidian（新建整章 / 边出片边增量追加）

> 注意：**新版 v4.0 产物自动读取 `04_成片交付/final_manifest.json` 定位终片 MP4，绝不要传 `--videos`**（传 `--videos` 仅用于 `--legacy` 旧版 V5.0 归档包，否则脚本会报错拦截）。

```powershell
# 1. 新建整章视频课（先 --dry-run 预检）
node study-vault/_scripts/import_v11_course.mjs --course <course-id> --title "<课程章名>" --v11 "study-video-studio/workspace/<ChXX>" --accent <teal|amber|blue|rose> --dry-run
node study-vault/_scripts/import_v11_course.mjs --course <course-id> --title "<课程章名>" --v11 "study-video-studio/workspace/<ChXX>" --accent <teal|amber|blue|rose>

# 2. 边出片边增量发布到已有课程（--append：只追加已出片的新集并更新总览表，绝不覆写已学集的笔记/进度/盲点）
node study-vault/_scripts/import_v11_course.mjs --course <course-id> --title "<课程章名>" --v11 "study-video-studio/workspace/<ChXX>" --accent <teal|amber|blue|rose> --append
# 可配合 --episodes <Ep01,Ep02> 仅发布指定集，或省略以自动发布所有已有 final_manifest.json 且尚未入库的集

# 3. 仅早期无 final_manifest.json 的旧版 V5.0 归档包（需配合 gsv-tts/references/pipeline_lessons.md）
node study-vault/_scripts/import_v11_course.mjs --course <course-id> --title "<课程章名>" --v11 "<旧V11章目录>" --legacy --videos "<MP4目录>"
```

### 如走 `motion-showreel` 轨道（软件操作/UI 演示片）入库
```powershell
node study-vault/_scripts/import_showreel_course.mjs --course <course-id> --title "<课程名>" --kind skill --accent amber --spec "<course-spec.json>"
```

---

## 五、统一视频验收与合片复检红线（单一真源）

1. **文稿与镜号对齐**：一个文稿段落对应一镜，按顺序核对 `segId` 与 `shotId`（如 `P01 ↔ S01`，自定义编号须在镜头显式写明 `segId`）；`subtitleText` 与 `ttsText` 逐字对应已审核 `04_script.json`；口播转读按学科包 `pack.json` 读音表处理，保留数字正负号。
2. **数据与视觉诚实**：实测图标注来源，模拟图写清假设和样本量，示意数值明确标注；动态计数器与画面数据同源；讲义、口播、画面三者对象/范围/先后/例外无冲突。
3. **审图与试听**：`render_contact_sheet.py` 默认每镜一帧（`--max-frames 9` 快速抽查），长镜头须核对前后变化、字幕遮挡与音画落点；自动校准只估计关键词起音，关键术语仍需人工试听抽检。
4. **交付清单守门**：仅运行 `audio-only` 时 `timeline.json` 会标记 `pendingVideo: true`，禁止把未重渲的新轴配旧片入库；正式合片必须先在临时目录核验 `1920x1080@30fps`、帧数与音轨时长（误差 ≤ 1 帧）通过后才原子替换 MP4 与 `final_manifest.json`。
5. **打包云端纯净包（改过 `core/docs`、`packs/` 或引擎组件后）**：
   ```powershell
   & .\GPT-SoVITS\venv\Scripts\python.exe -X utf8 study-video-studio/scripts/build_cloud_bundle.py --all
   ```
6. **本机离线回归测试**：
   ```powershell
   node pipeline/tests/study_flow.mjs
   & .\GPT-SoVITS\venv\Scripts\python.exe -B -X utf8 pipeline/tests/video_flow.py
   ```
