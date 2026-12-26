# Study Workbench · AI 原生学习工作台（v4.2）

[English](README.md) | [简体中文](README.zh-CN.md)

> 一套面向 AI Agent 时代开源构建的 **「原始资料全格式导入 → 5 路智能分诊 → 无损合入 Obsidian 知识库与 AI 伴读驾驶舱 → Remotion + GSAP 多学科教学动画生成」** 全栈学习工程平台。

---

## 一、端到端工作流

```text
[1. 原始资料导入]             [2. AI Agent 五路加工]            [3. 知识库无损落地]
pipeline/intake.py     ──▶    AGENTS.md (统一总指挥入口)  ──▶   pipeline/receive.mjs
PDF/PPTX/DOCX/EPUB/URL        ├─ 01_video_triage (15s速读)       + Obsidian 驾驶舱「📥 导入」
B站/YouTube/本地MP4           ├─ 02_external_video (视频直连)     ├─ _inbox/ (速读笔记)
自动抽文 + 扫描检测 + 关键帧    ├─ 03_text_and_concepts (≤5500字)  ├─ 01_Courses/ (保进度/保笔记)
                              ├─ 04_video_studio (3科动画包)      └─ 02_Concepts/ (原子概念卡+索引)
                              └─ 05_motion_showreel (代码动效片)
```

---

## 二、教学动画实拍效果（Study Video Studio 真实渲染拼图）

### 数学与动力学包（暗黑 3b1b 风格 · `Math-Demo-E01`）
![Math Demo Contact Sheet](docs/assets/math-demo-contact-sheet.png)

### 心理学与认知神经包（暖白期刊风格 · `Psych-Demo-E01`）
![Psych Demo Contact Sheet](docs/assets/psych-demo-contact-sheet.png)

---

## 三、核心模块

- **`pipeline/`**：跨平台原始资料提取器（`intake.py`）、无损合并接包引擎（`receive.mjs` / `receive_zip.py`，含冲突预检、防路径穿越、自动备份与幂等重跑）及自动化测试套件。
- **`study-vault/`**：Obsidian 学习驾驶舱模板、纯文本课程自动质检（`validate_text_course.mjs`）、视频/动效增量入库脚本，以及自研插件 **`study-workbench-bridge`**（驾驶舱 UI、双模导入弹窗、流式 AI 伴读侧栏、本地视频播放联动与快捷键控制）。
- **`study-video-studio/`**：基于 Remotion 4 + React 18 + GSAP 3.15 + KaTeX 的严格 TypeScript 教学动画引擎，内置 `bio` / `math` / `psych` 三套学科视觉包与 3 支完整标杆 Demo（`Bio-Demo-E01`、`Math-Demo-E01`、`Psych-Demo-E01`），并配有声字一致门禁（`validate_episode.py`）、弹性时间轴合片（`local_gsv_finalize.py` / `batch_finalize.py`）与 SHA-256 校验云端渲染桥（`cloud_render_bridge.py`）。
- **`.agents/skills/`**：面向 Codex / Claude Code / Gemini 等编码代理的模块化工作台技能。

---

## 三、快速上手

```bash
# 1. 运行 Node.js 回归测试与纯文本课程校验
npm test

# 2. 安装 Python 依赖并运行视频/流水线单元测试
pip install -r pipeline/requirements.txt
python -m unittest discover -s pipeline/tests -p "*_unit.py" -v
python pipeline/tests/video_flow.py

# 3. 启动教学动画引擎并运行 TypeScript 严格类型检查
cd study-video-studio/engine
npm install
npm run gen:root
npm run typecheck
npm run studio
```

### 方式 A：通过 Obsidian BRAT 一键安装插件
1. 在 Obsidian 中安装并启用社区插件 **BRAT**；
2. 点击 **Add Beta Plugin**，填入仓库地址：`https://github.com/rgbhub/study-workbench`；
3. 启用 **Study Workbench Bridge** 并在插件设置里填入 OpenAI 兼容接口地址与 Key。

### 方式 B：直接打开仓库内置示例库
1. 用 Obsidian 打开仓库中的 `study-vault/`，启用社区插件 `Study Workbench Bridge`。
2. 复制 `study-vault/.obsidian/plugins/study-workbench-bridge/data.example.json` 为 `data.json`，填入任意 OpenAI 兼容接口地址与 Key。
3. 打开 `00_Dashboard/学习总览.md` 与 `01_Courses/getting-started-demo/` 即可体验完整工作流。

---

## 四、贡献、安全与开源协议

- 参与贡献请阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 与 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)。
- 安全漏洞披露请参考 [SECURITY.md](SECURITY.md)。
- 版本变更记录详见 [CHANGELOG.md](CHANGELOG.md)。
- 本项目基于 [MIT License](LICENSE) 开源。
