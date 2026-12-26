# Study Video Studio · 多学科教学动画统一工厂

> 一套本地单一真源仓库：**共享 Core 主干（Remotion + KaTeX + 弹性时间轴 + 动词卡点 + 双模本地/云桥配音出片） + 3 套严格独立学科包（`bio` / `math` / `psych`） + 一键纯净云端 `.zip` 打包器**。
>
> **全流程主控 Skill**：[`.agents/skills/study-video-studio/SKILL.md`](../.agents/skills/study-video-studio/SKILL.md)

## 三套学科包一览

| Pack ID | 定位 | 视觉风格 | 标杆 Demo | 打包产物 |
|---|---|---|---|---|
| `bio` | 生化与细胞生物学 | 奶油纸底包豪斯（`#F1E9DA`）+ Core8 / BIO-* | `Bio-Demo-E01` | `dist/StudyVideoStudio_Bio_CloudBundle.zip` |
| `math` | 数学、统计与动力学 | 暗黑 3b1b 动态几何黑板（`#0B0E14`）+ KaTeX + 7 大参数化组件 | `Math-Demo-E01` | `dist/StudyVideoStudio_Math_CloudBundle.zip` |
| `psych` | 心理学与认知神经科学 | 暖白 Nature Reviews / Vox 期刊风（`#FAF9F6`）+ 8 大认知/脑科学组件 | `Psych-Demo-E01` | `dist/StudyVideoStudio_Psych_CloudBundle.zip` |

## 高频命令（从工作台根目录执行）

```powershell
# 1. 一键重打单科纯净云端 .zip（Merged 3 包 + Split 4 包）
& .\GPT-SoVITS\venv\Scripts\python.exe -X utf8 study-video-studio/scripts/build_cloud_bundle.py --all

# 2. 本机 15 秒生成关键帧拼图 Contact Sheet 审片
cd study-video-studio/engine
& ..\..\GPT-SoVITS\venv\Scripts\python.exe -X utf8 scripts/render_contact_sheet.py --episode Math-Demo-E01

# 3A. 模式 A：纯本机单集 / 批量串行真声重渲
& ..\..\GPT-SoVITS\venv\Scripts\python.exe -X utf8 scripts/local_gsv_finalize.py --chapter <ChXX> --episode <EpId> --pack <bio|math|psych> --preset ruanmei --speed 1.08 --render-mode rerender
& ..\..\GPT-SoVITS\venv\Scripts\python.exe -X utf8 scripts/batch_finalize.py --chapter <ChXX> --pack <bio|math|psych> --preset ruanmei --speed 1.08

# 3B. 模式 B：大规模章节本机 audio-only 配音 + 云端渲染桥
& ..\..\GPT-SoVITS\venv\Scripts\python.exe -X utf8 scripts/cloud_render_bridge.py pack --chapter <ChXX> --pack <bio|math|psych> --preset ruanmei --speed 1.08
& ..\..\GPT-SoVITS\venv\Scripts\python.exe -X utf8 scripts/cloud_render_bridge.py accept-all --chapter <ChXX> --pack <bio|math|psych>

# 4. 入库 Obsidian（新建整章或 --append 增量追加；新版勿传 --videos）
node ../../study-vault/_scripts/import_v11_course.mjs --course <course-id> --title "<课程章名>" --v11 "../workspace/<ChXX>" --accent <teal|amber|blue|rose>
```
