# Seedance 2.0 视频生成工作流

这是一个基于火山引擎方舟大模型（Volcengine Ark）平台的 Seedance 2.0 视频生成工具集。通过这个项目，您可以轻松实现：
- 多种模式（文生视频、图生视频等）的单次视频生成
- 丝滑连贯的多镜头连续视频生成
- 自动化多段短视频无损拼接长视频

## 🚀 快速开始前：必须配置

在开始使用前，请确保您已经拥有火山引擎方舟平台的 **API Key** 以及 **Seedance 2.0 模型的接入点 ID**。

1. **配置 API Key**：
   建议通过设置环境变量的方式来配置您的 API Key。
   - **macOS / Linux**:
     在终端中运行：`export ARK_API_KEY="your-api-key-here"`
   - **Windows (PowerShell)**:
     在终端中运行：`$env:ARK_API_KEY="your-api-key-here"`
   
   *(如果不方便设置环境变量，您也可以直接在每个脚本中的 `api_key = os.getenv(...)` 处硬编码您的 Key。)*

2. **配置 Model ID**：
   在各个脚本（`seedance.py` 和 `continuous_generation.py`）中，找到以下代码并替换为您自己在方舟控制台上创建的模型接入点 ID：
   ```python
   model_id = "ep-20260407211329-bcmm4"  # 替换为您自己的模型 ID
   ```

---

## 📦 环境与依赖安装

请根据您的操作系统，按照以下步骤准备运行环境。

### 1. 安装 Python 依赖
首先，确保您安装了 Python 3.x。建议您在一个虚拟环境（venv）中安装依赖：
```bash
# 安装火山引擎方舟 SDK 及网络请求库
pip install 'volcengine-python-sdk[ark]' requests
```

### 2. 安装 FFmpeg (用于视频拼接)
视频拼接功能 (`concat_videos.py`) 强依赖于开源的多媒体框架 `ffmpeg`。

- **macOS 用户**:
  建议通过 Homebrew 安装：
  ```bash
  brew install ffmpeg
  ```
  *(可通过 `ffmpeg -version` 验证是否安装成功)*

- **Windows 用户**:
  1. 通过包管理器 Scoop 安装：`scoop install ffmpeg`，或者使用 winget：`winget install ffmpeg`。
  2. 或者前往 [FFmpeg 官网](https://ffmpeg.org/download.html) 下载已编译的 Windows 压缩包，解压后将其中的 `bin` 文件夹路径添加到系统的**环境变量 PATH** 中。
  *(在终端输入 `ffmpeg -version` 测试是否生效)*

---

## 🛠 功能介绍与使用指南

本项目包含了三个核心脚本文件：

### 1. 单镜头视频生成 (`seedance.py`)
用于生成单个视频片段。内部已封装了四种强大的生成模式：
- **文生视频 (text2video)**：通过提示词发挥创意，具有较大随机性。
- **图生视频-首帧 (image2video_first)**：基于指定的首帧图片，让静态画面动起来。
- **图生视频-首尾帧 (image2video_first_last)**：提供首帧和尾帧，模型自动实现平滑过渡。
- **图生视频-参考图 (image2video_ref)**：提取参考图（1-4张）特征，高度还原风格与细节。

**使用方法**：
打开 `seedance.py` 文件，滚动到最下方 `if __name__ == "__main__":` 处，取消注释您想体验的模式示例并填入您自己的提示词/图片链接，然后在终端运行：
```bash
python seedance.py
```
*(生成的视频会自动下载到项目根目录的 `outputs` 文件夹下)*

### 2. 连续多镜头生成 (`continuous_generation.py`)
如果您想生成一段具备故事情节、镜头丝滑切换的长视频，可以使用这个脚本。
它会按照您提供的分镜提示词数组，连续提交任务。并且**自动将上一个视频的最后一帧，作为下一个视频的首帧输入**。

**使用方法**：
打开 `continuous_generation.py`，在 `prompts` 列表中编写您的分镜剧本，设置好 `initial_image_url`，然后运行：
```bash
python continuous_generation.py
```
*(生成的视频会按序号 `001.mp4`, `002.mp4` 自动保存到 `outputs` 文件夹)*

### 3. 视频拼接与合并 (`concat_videos.py`)
在运行完连续生成脚本后，您会得到多个短视频分段。这个脚本可以快速将它们无缝拼接成一个完整的长视频。

**使用方法**：
```bash
# 默认拼接 outputs 文件夹下的视频，输出为 final_video.mp4
python concat_videos.py

# 您也可以自定义输入目录和输出文件名
python concat_videos.py --dir "my_videos" --output "my_movie.mp4"
```

---

## ⚙️ 参数配置详解

在 `seedance.py` 和 `continuous_generation.py` 脚本中，您会看到一个强大的 `generate_video` 方法。为了帮助您更好地控制视频的输出效果，以下是各个关键参数的含义与说明：

| 参数名称 | 含义说明 | 默认值 / 可选值示例 |
|---------|---------|------------------|
| **`mode`** | 生成模式。控制模型如何理解您的输入。 | - `text2video`: 文生视频<br>- `image2video_first`: 图生视频(基于首帧)<br>- `image2video_first_last`: 图生视频(基于首尾帧)<br>- `image2video_ref`: 图生视频(基于参考图) |
| **`prompt`** | 提示词。描述您期望的画面内容、动作、运镜、风格等。 | 任意字符串。例如："女孩微笑着走向镜头，背景是夕阳" |
| **`image_urls`** | 图像素材链接。在**图生视频**模式下必须提供。 | URL列表（`["url1", "url2"]`）。参考图模式最多支持 4 张。 |
| **`generate_audio`** | 是否生成有声视频。 | `True` 或 `False` |
| **`ratio`** | 视频宽高比。文生视频常用特定比例，图生视频建议让其自动适应图片比例。 | - `"16:9"` / `"9:16"`<br>- `"1:1"`<br>- `"adaptive"` (图生视频自适应) |
| **`resolution`** | 视频分辨率。决定画面的清晰度。 | - `"720p"` (默认)<br>- `"1080p"`<br>- `"2k"` |
| **`duration`** | 视频时长（秒）。与 `frames` 互斥（二选一）。 | `5`, `10`, `15` 等数字 |
| **`frames`** | 视频总帧数。如果您更关注帧数而不是秒数，可以传此参数，这会覆盖 `duration`。 | `29`, `60`, `120` 等数字（可选） |
| **`seed`** | 随机种子。输入相同的 `seed` 和提示词，通常会生成类似的结果。 | `11` (默认) |
| **`camera_fixed`** | 是否固定镜头。设置为 `True` 时画面视角固定不移动。 | `True` 或 `False` (默认) |
| **`watermark`** | 是否在生成的视频上添加水印。 | `True` 或 `False` |

> **提示**：如果您是新手，可以直接修改 `seedance.py` 最下方的测试示例代码块。绝大多数参数都已经为您设置了默认值，您只需重点关注 `mode`、`prompt` 和 `image_urls` 即可！

---

## 📂 目录结构说明
- `images/`：存放您的本地参考图片原料（可选）。
- `videos/`：存放您的本地参考视频原料（可选）。
- `audios/`：存放您的本地参考音频原料（可选）。
- `outputs/`：程序默认的输出文件夹，所有生成的视频成品都会存放在这里。
- `seedance.py`：单镜头生成脚本。
- `continuous_generation.py`：连续多镜头生成脚本。
- `concat_videos.py`：视频拼接工具。