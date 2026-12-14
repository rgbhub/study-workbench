# Track 4 · 多学科教学动画工厂 (`video-studio` · 演进自 V11 V5.0/V5.1)

> 适用场景：概念本身依赖**动态空间演化、连续几何变换、力学流形或跨脑区/跨区室信号流转**（如 SVD 形变、吸引子分岔、贝叶斯后验更新、神经通路信号流），且用户明确要产出教学动画短片。
>
> **版本演进说明**：本工厂直接承接并超越早先 `V11_子代理全流程总包_V5.0 / V5.1`（原 V5.0 仅单科生化包），重构为「共享 Core 14 核 + 3 科解耦样式（`math`/`psych`/`bio`）+ GSAP 3.15.1 + 零散文视觉 + 双模 `dist/split` 云端包」。

---

## 一、云端最小按需读包原则

不要在通用上下文里一次性读完 `study-video-studio/` 全部代码，请只锁定对应学科（`math` / `psych` / `bio`）并读这 4 份精华文档：

1. [`study-video-studio/core/docs/00_主控总指挥协议.md`](../../study-video-studio/core/docs/00_主控总指挥协议.md)（全流程与 10 行分镜规则）
2. [`study-video-studio/core/docs/04_1_纯文本精读讲义规范.md`](../../study-video-studio/core/docs/04_1_纯文本精读讲义规范.md)（分集拍板后独立产出的统一纯文本讲义心法，与讲解稿台词解耦）
3. [`study-video-studio/core/docs/05_通用积木点菜卡与反AI味宪法.md`](../../study-video-studio/core/docs/05_通用积木点菜卡与反AI味宪法.md)（4 层 14 核 + 词语力学 + 零散文视觉规范）
4. 对应学科风格卡：
   - 数学/物理：`study-video-studio/packs/math/docs/05_创意美学与动画师指南.md`（标杆：`engine/src/episodes/Math-Demo-E01/Episode.tsx`）
   - 心理/认知：`study-video-studio/packs/psych/docs/05_创意美学与动画师指南.md`（标杆：`engine/src/episodes/Psych-Demo-E01/Episode.tsx`）
   - 生化/细胞：`study-video-studio/packs/bio/docs/05_创意美学与动画师指南.md`（标杆：`engine/src/episodes/Bio-Demo-E01/Episode.tsx`）

---

## 二、执行节奏与交还路径

1. **阶段 A（停下等拍板）**：输出整章概念整理与 `04_0_分集策划表.md`，等用户拍板集数。
2. **阶段 B（纯文本精读讲义，分集拍板后独立产出，与台词解耦）**：遵循统一纯文本讲义规范 `04_1_纯文本精读讲义规范.md`，输出 `===WB_FILE: study-video-studio/workspace/<ChXX>/<EpId>/01_文稿/reading_note.md ===`。
3. **单集 2 棒合一产片**：
   - **棒 1 编剧（讲解稿台词）**：输出 `===WB_FILE: study-video-studio/workspace/<ChXX>/<EpId>/01_文稿/04_script.json ===`。
   - **棒 2 视觉导演兼动画师**：先写 10 行分镜草图（主角/连续性/反差，禁止凑微效配额），再写 `timeline.json` 与 `Episode.tsx`（落于 `study-video-studio/engine/src/episodes/<EpId>/` 或 `workspace/...`）；画面不放长散文，抽象过程用 **2–6 字“以词代物”** 关键词演化。
4. **本机配音与入库（分两种环境）**：
   - **纯云端（无本机连接，如普通网页 Gemini）**：交付 `workspace/<ChXX>/` 与 `engine/src/episodes/<EpId>/` 后停止，由用户回本机执行。
   - **已直连本机电脑的云端 GPT / Codex**：主力文稿、TSX 编写与 `tsc`/`validate_episode.py` 校验继续在云电脑完成；到了需要 **本机 GPT-SoVITS 真声配音、重渲 MP4 与入库 Obsidian** 时，直接将产物落回本机工作台并按 `study-video-studio/core/docs/08_本地配音与入库指南.md` 调用本机程序一次闭环：
     ```powershell
     # 1) 确认本机 GPT-SoVITS CPU 服务就绪（必须串行调用，单次超时 ≥ 300s，勿并发配音）
     python .agents/skills/gsv-tts/scripts/svc.py ensure
     # 2) 校验并本机真声重渲（需与 04_script.json 一致的 --pack）
     cd study-video-studio/engine
     npx tsc --noEmit
     python scripts/validate_episode.py --stage code --episode <EpId> --pack <bio|math|psych>
     python scripts/local_gsv_finalize.py --episode <EpId> --pack <bio|math|psych> --preset ruanmei --speed 1.08 --render-mode rerender
     # 3) 一键入库 Obsidian（自动核验 final_manifest.json 并挂载独立 reading_note.md）
     node ../../study-vault/_scripts/import_v11_course.mjs --course <course-id> --title "<章名>" --v11 "../workspace/<ChXX>" --accent <teal|amber|blue|rose>
     ```
