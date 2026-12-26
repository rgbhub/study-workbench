# Track 4 · 多学科教学动画工厂 (`video-studio`)

> 适用场景：学科概念依赖**动态空间演化、连续几何变换、力学流形或跨脑区/跨区室信号流转**（`bio` / `math` / `psych`），且需要配套知识库与声画精准对齐的教学动画片。
> **本机完整全流程主控 Skill**：[`.agents/skills/study-video-studio/SKILL.md`](../../.agents/skills/study-video-studio/SKILL.md)（软件操作演示 / UI 动效请改走 Track 5 [`05_motion_showreel.md`](05_motion_showreel.md)）。

---

## 一、云端最小按需读包原则

锁定对应学科（`math` / `psych` / `bio`），仅按当前阶段选读下列文件（不要一次全读三科源码）：

1. [`study-video-studio/core/docs/00_主控总指挥协议.md`](../../study-video-studio/core/docs/00_主控总指挥协议.md)（全流程、10 行分镜与统一视频验收规则）
2. [`study-video-studio/core/docs/04_1_纯文本精读讲义规范.md`](../../study-video-studio/core/docs/04_1_纯文本精读讲义规范.md)（分集拍板后独立产出的 `reading_note.md`，与讲解稿台词解耦）
3. [`study-video-studio/core/docs/05_通用积木点菜卡与反AI味宪法.md`](../../study-video-studio/core/docs/05_通用积木点菜卡与反AI味宪法.md)（4 层 14 核 + 零散文视觉规范）
4. 对应学科风格卡 + 标杆集：
   - `math`：`study-video-studio/packs/math/docs/05_创意美学与动画师指南.md` + `engine/src/episodes/Math-Demo-E01/Episode.tsx`
   - `psych`：`study-video-studio/packs/psych/docs/05_创意美学与动画师指南.md` + `engine/src/episodes/Psych-Demo-E01/Episode.tsx`
   - `bio`：`study-video-studio/packs/bio/docs/05_创意美学与动画师指南.md` + `engine/src/episodes/Bio-Demo-E01/Episode.tsx`

---

## 二、执行节奏与交还路径

1. **阶段 A（停下等拍板）**：按 `01-03_知识拆解与概念卡规范.md` 产出 `workspace/<ChXX>/00_整章知识库/` 与 `04_0_分集策划表.md`，等用户拍板集数。
2. **阶段 B（配套纯文本讲义，与台词解耦）**：输出 `===WB_FILE: study-video-studio/workspace/<ChXX>/<EpId>/01_文稿/reading_note.md ===`。
3. **单集 2 棒合一产片**：
   - **棒 1 编剧**：按 `04_声字同源编剧规范.md` 输出 `workspace/<ChXX>/<EpId>/01_文稿/04_script.json`，过 `validate_episode.py --stage script --pack <pack>`。
   - **棒 2 导演兼动画师**：写 10 行分镜草图 `storyboard.md` → 写 `engine/src/episodes/<EpId>/{timeline.json,Episode.tsx}` → 过 `gen_root.py` + `tsc --noEmit` + `validate_episode.py --stage code --pack <pack>` + 拼图审帧。
4. **配音出片与入库（按执行环境二选一）**：
   - **纯云端（无本机连接）**：交付 `workspace/<ChXX>/` 与 `engine/src/episodes/<EpId>/` 后停止，由用户回本机执行。
   - **已直连本机电脑的云端 GPT / Codex**：文稿、TSX 与静态校验留在云电脑；配音出片与入库按 [`08_本地配音与入库指南.md`](../../study-video-studio/core/docs/08_本地配音与入库指南.md) 执行（支持 **模式 A 纯本机单集/批量串行 `batch_finalize.py`** 与 **模式 B 本机 `audio-only` 配音 + 云端渲染桥 `cloud_render_bridge.py`**；入库用 `import_v11_course.mjs`，支持 `--append` 增量发布，新版**勿传 `--videos`**）。

> 视频验收细则与本机合片复检红线以 `00_主控总指挥协议.md`、`08_本地配音与入库指南.md` 及 `.agents/skills/study-video-studio/SKILL.md` 为唯一真源，此处不再重复粘贴。
