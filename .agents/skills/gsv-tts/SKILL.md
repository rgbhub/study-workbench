---
name: gsv-tts
description: >
  本机语音合成：把中文文本变成《崩坏：星穹铁道》等 24 个角色的语音 wav。
  服务跑在本机 CPU 上（GPT-SoVITS），无需联网、无需显卡、无需 API key。
  当用户要求「生成语音」「说话」「配音」「朗读」「转成语音」「用某某角色的声音」
  「TTS」「语音克隆」「说一句话」，或提到具体角色名（卡芙卡、大黑塔、黄泉、流萤、
  银狼、知更鸟、三月七、镜流、姬子、阮梅、黑塔、停云、克拉拉、帕姆、开拓者、
  白露、符玄、花火、藿藿、纪录片男声 / 普通男声旁白）时使用。
  也适用于：给视频配旁白、批量生成台词、做有声内容、需要 wav 音频文件的任何场景。
  注：本 Skill 专注底层语音合成（`svc.py` / `say.py` / `doctor.py`）；
  若用户要走「学习工作台视频交付包接包 → 拼图审片 → 配音出片 → 入库 Obsidian」全流程，请直接交由 `study-video-studio` Skill 执行
  （仅早期旧版 V5.0 `V11_ChXX` 归档包查阅本目录 `references/pipeline_lessons.md`）。
---

# GSV 本机语音合成

把中文文本合成为角色语音。**模型在本机 CPU 上跑，不要连网、不要找 API。**

> **先分流：你做的是哪件事？**
> - **合成几句台词 / 一段旁白 / 批量干声 WAV** → 读本页，用 `svc.py` + `say.py`
> - **学习工作台 v4 教学视频交付包（接包 → 审片 → 配音重渲/云桥 → 入库 Obsidian）** → 直接切换至 **`study-video-studio` Skill**（`.agents/skills/study-video-studio/SKILL.md`）
> - **早期旧版 V5.0 归档包（`V11_ChXX_...总包.zip`）** → 读 **`references/pipeline_lessons.md`**（历史兼容）

## 核心事实（先看这个，省很多时间）

| 事实 | 说明 |
|---|---|
| **慢是正常的** | 一句 3-5 秒的话要 4–20 秒。这是 CPU 推理，不是卡住 |
| **超时必须 300 秒** | 默认 30 秒一定失败 |
| **必须串行** | 并发不省时间，只会排队。一句返回了再发下一句 |
| **只支持中文** | 英文能读但效果差，日文会乱。硬要用英文就直说效果不好 |
| **输出固定** | 单声道 32000 Hz 16-bit WAV |
| **角色名是英文 slug** | `kafka` 对，`卡芙卡` 错。别凭印象拼 |

## 三步走

### 1. 确认服务活着

```bash
python scripts/svc.py status
```

返回 `{"ok": true, "port": 9882, "count": 24, ...}` 就是好的。

**如果 `ok: false`，先起服务**（约 20-90 秒，别急着重试）：

```bash
python scripts/svc.py ensure
```

这一步会自己拉起后台服务并等到就绪。**起不来会明确告诉你原因**（模型缺失/端口占用/依赖问题），照提示处理，不要盲目重试。

拿不准整体状态时，跑一次完整体检：

```bash
python scripts/doctor.py
```

检查环境、权重文件、服务、合成、错误处理共 9 项，最后一行是 `结果：9/9 通过` 就一切正常。

### 2. 查角色（不确定 slug 时必做）

```bash
python scripts/svc.py presets
```

返回 `{"ok": true, "count": 24, "presets": [{"slug":"kafka","label":"卡芙卡…"}, ...]}`。

**只能使用返回的 slug。** 用户说「卡芙卡」→ 你查表得到 `kafka`。

### 3. 合成

```bash
python scripts/say.py "要说的文本" --preset kafka -o out.wav
```

成功返回：

```json
{"ok": true, "file": "D:\\...\\out.wav", "bytes": 153644, "preset": "kafka",
 "sample_rate": 32000, "duration_s": 2.4, "elapsed_s": 12.3, "text": "..."}
```

**通过判据**：`ok: true` + `sample_rate: 32000` + `duration_s > 0.5`。

---

## 角色对照表

24 个角色，脚本会自动读 `presets.json`，下表仅供你选角色时参考：

| 用户可能说 | slug | 备注 |
|---|---|---|
| 卡芙卡 | `kafka` | v2ProPlus |
| 大黑塔 | `herta_big` | v2ProPlus。**注意不是 `herta`** |
| 黑塔 / 四星黑塔 | `herta` | v2，人偶形态 |
| 黄泉 | `acheron` | v2ProPlus，音调低 |
| 流萤 | `firefly` 或 `firefly_pp` | v2 / v2ProPlus |
| 银狼 | `silverwolf` 或 `silverwolf_pp` | v2 / v2ProPlus |
| 知更鸟 | `robin` 或 `robin_pp` | v2 / v2ProPlus |
| 三月七 | `march7` | v2ProPlus |
| 镜流 | `jingliu` | v2ProPlus |
| 姬子 | `himeko` | v2ProPlus |
| 阮•梅 | `ruanmei` | v2 |
| 停云 | `tingyun` | v2 |
| 克拉拉 | `clara` | v2 |
| 帕姆 | `pom` | v2，吉祥物 |
| 开拓者（男） | `caelus` | v2，游戏男声 |
| **纪录片解说男声 / 普通男声旁白** | `narrator_male` | **默认角色**。v2Pro，宣传片旁白首选。Apache-2.0 纯合成音色（非真人），低沉播音腔 |
| 白露 | `bailu` | v2 |
| 符玄 | `fuxuan` | v2 |
| 花火 | `sparkle` | v2 |
| 藿藿 | `huohuo` | v2 |
| 碧蓝航线 | `azurlane` | 多舰船共用 |

**同角色有两版时**（`firefly` vs `firefly_pp`）：`_pp` 是 v2ProPlus，音质通常更好但略慢。用户没指定就随便选一个，或者先说一声。

**音色高低参考**（用户要「低沉」或「明亮」时用这个选）：

| 音域 | 角色 | F0 |
|---|---|---|
| 最低沉（男声） | 开拓者（男）/ 纪录片解说男声 | 96–99 Hz |
| 最低沉（女声） | 黄泉 | 175 Hz |
| | 阮•梅 | 206 Hz |
| | 卡芙卡、姬子 | 216 Hz |
| 中间 | 镜流 / 三月七 / 银狼 | 229–251 Hz |
| 明亮 | 大黑塔、帕姆 | 277–278 Hz |
| 最高 | 流萤 | 337 Hz |

---

## 批量合成

写一个文本文件，每行一条：

```text
default: ruanmei

第一句，用默认角色。
第二句，还是默认角色。
kafka|命运的丝线早已织好。
herta_big|人偶啊，你也想成为我的杰作吗？
```

规则：
- `default: <slug>` 设默认角色
- `<slug>|<文本>` 单行指定角色
- `#` 开头是注释，空行跳过

然后：

```bash
python scripts/say.py --batch lines.txt --outdir out/
```

**批量是这次调用的正确姿势。** 逐条调 `say.py` 会反复付 HTTP 开销，批量走一次连接。

返回带 `spoken` / `failed` / 总耗时 / 每条明细。

**一次别超过 20 条**，否则可能撞超时。长了就分批。

---

## 参数

| 参数 | 说明 |
|---|---|
| `--preset` | 角色 slug |
| `-o/--out` | 输出路径，默认 `D:\agent\GPT-SoVITS\out\skill\` |
| `--speed` | 语速倍率，默认 1.0。0.8 慢，1.2 快 |
| `--seed` | 固定随机种子，让结果可复现 |
| `--batch` | 批量文件 |
| `--outdir` | 批量输出目录 |

---

## 文本处理规则

- **单次 ≤ 100 字**。更长就拆句分别合成，再按顺序拼接
- 标点当停顿用，**保留逗号和句号**，效果更好
- 不要传空字符串（返回 400）
- 不要传 SSML / 控制符 / emoji
- 拆句时按语义拆，别在词中间断

---

## 失败处理

| 返回 | 含义 | 你该做什么 |
|---|---|---|
| `ok: false, error: 语音服务没在跑` | 服务停了 | 跑 `svc.py ensure`，等它返回再重试一次 |
| `HTTP 404 未知角色` | slug 拼错 | 跑 `svc.py presets` 用准确 slug，**别猜** |
| `HTTP 400 text is required` | 文本空 | 检查参数 |
| `HTTP 500` | 推理出错 | 把 `error` 原文转告用户，**最多重试 1 次** |
| 连接被拒 | 服务崩了 | `svc.py status` 确认，再 `ensure` |

**不要**：反复重试同一个失败请求、猜着换角色名、跳过 status 直接合成。

---

## 什么时候别用它

- **实时对话**：RTF 3.3-3.8，生成 1 秒音频要 3.3 秒，做不到实时
- **长文本**：一次 100 字以上会超时，得拆
- **非中文**：模型是中文训练的
- **直接要「带 BGM/音效的成品音频」**：`say.py` 只出干声。但整包课件出片例外——
  路线 B 的 `local_gsv_finalize.py` 会把配音和 120BPM 节拍、SFX 一起混成母带。
- **要自己写合成循环**：一次几十句就上 `--batch`，别在 shell 里 for 循环调 `say.py`

---

## 与学习工作台教学视频工厂的衔接

- **现役 v4 工作台视频包（`study-video-studio`）**：不要在这里逐句硬拼或手敲旧命令，直接交由 **`.agents/skills/study-video-studio/SKILL.md`** 统筹（包含 `receive.mjs` 接包、`local_gsv_finalize.py` / `batch_finalize.py` 串行出片、`cloud_render_bridge.py` 云端渲染桥以及 `import_v11_course.mjs` 新建/增量入库）。本 Skill 仅作为其底层 `svc.py` / `say.py` 语音引擎。
- **早期旧版 V5.0 归档包（`V11_ChXX_...总包.zip`）**：仅作历史兼容保留，完整流程与坑位速查见 **`references/pipeline_lessons.md`**。

---

## 深入细节

需要改采样参数、内部 API、加新角色、排查推理问题时看：

- `references/api.md` —— HTTP 接口完整说明，含请求/响应字段
- `references/internals.md` —— 底层调用、热切换原理、常见报错
- `references/batch_example.txt` —— 批量文件示例，可直接改
- `references/pipeline_lessons.md` —— 交付包配音成片流水线与踩坑速查

## 脚本清单

| 脚本 | 作用 |
|---|---|
| `scripts/svc.py` | `status` / `ensure` / `stop` / `presets` —— 服务生命周期 |
| `scripts/say.py` | 合成（单句 / 批量） |
| `scripts/doctor.py` | 9 项完整体检 |

**`svc.py stop` 默认会清掉本 skill 管理端口上的服务**，不影响你用别的方式开的进程。只想停特定端口就 `svc.py stop 9890`。

## 环境事实

| 项 | 值 |
|---|---|
| 仓库 | `D:\agent\GPT-SoVITS` |
| Python | `D:\agent\GPT-SoVITS\venv\Scripts\python.exe` |
| 服务端口 | 9882（常驻网关）或 9890（本机服务），自动探测 |
| 角色配置 | `agent-kit\presets.json` |
| 默认输出目录 | `D:\agent\GPT-SoVITS\out\skill\` |
| 状态文件 | `D:\agent\GPT-SoVITS\out\gsv_tts_state.json` |
| 设备 | CPU（Ryzen 7 8845HS，无独显） |

> 注意：`skills/` 目录和系统 `TEMP` 对 Python 进程**只读**（实测 PermissionError）。
> 所以状态文件写在仓库 `out/` 下，不要在 skill 目录里写任何运行时文件。
