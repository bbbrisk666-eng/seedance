# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Seedance 2.0 视频生成工作流 - 基于火山引擎方舟大模型（Volcengine Ark）平台的 AI 视频生成工具集。包含：
- **CLI 脚本**: 单镜头生成、连续多镜头生成、视频拼接
- **桌面客户端**: Tauri + React + FastAPI 全栈应用

## Architecture

### CLI 脚本（项目根目录）
- **seedance.py**: 单镜头生成主脚本，4 种生成模式（text2video, image2video_first, image2video_first_last, image2video_ref）
- **continuous_generation.py**: 连续多镜头生成，自动将上一视频尾帧作为下一视频首帧
- **concat_videos.py**: FFmpeg 无损拼接工具
- **generate_singing.py**: 唱歌视频生成示例

### 桌面客户端（client/ + backend/）
```
├── client/                    # Tauri + React 前端
│   ├── src/
│   │   ├── App.tsx            # 主界面（侧边栏任务列表 + 视频预览 + 控制面板）
│   │   ├── components/        # UI 组件（SettingsPanel, VideoPreview, HistoryList）
│   │   ├── hooks/useApi.ts    # API hooks（useGenerate, useTasks, useTask）
│   │   └── lib/api.ts         # API 客户端（调用后端 /api/* 端点）
│   ├── src-tauri/             # Tauri Rust 层（启动 Python sidecar）
│   └── package.json
│
├── backend/                   # Python FastAPI 后端
│   ├── main.py                # FastAPI 入口（端口 8000）
│   ├── api/routes.py          # REST API 端点
│   ├── api/models.py          # Pydantic 数据模型
│   ├── services/generator.py  # 视频生成服务（封装 Volcengine SDK）
│   ├── services/storage.py    # JSON 文件存储（~/.seedance-client/）
│   ├── services/concat.py     # FFmpeg 拼接服务
│   └── utils/                 # 工具类（file_lock, thumbnail, cleanup）
│
└── outputs/                   # 生成的视频输出目录
```

### API 工作流程
1. 前端提交任务 → 后端创建 task 记录
2. 后台任务调用 `client.content_generation.tasks.create()` 提交生成
3. 轮询 `client.content_generation.tasks.get(task_id)` 查询状态
4. 状态为 `succeeded` 时保存视频 URL 和本地路径

### 模式映射（Frontend ↔ Backend）
| Frontend Mode | Backend Mode |
|--------------|--------------|
| text-to-video | text2video |
| all-around | all_ref |
| image-to-video | image2video_first |
| first-last-frame | image2video_first_last |
| image-reference | image2video_ref |

## Environment Setup

### Python 依赖
```bash
python -m venv .venv
source .venv/bin/activate
pip install 'volcengine-python-sdk[ark]' requests
pip install -r backend/requirements.txt  # 桌面客户端后端
```

### FFmpeg（视频拼接必需）
```bash
brew install ffmpeg
ffmpeg -version  # 验证
```

### 必需配置
```bash
export ARK_API_KEY="your-api-key"
```
Model ID 在 `seedance.py:157` 和 `continuous_generation.py:40`，或通过桌面客户端设置面板配置。

## Running

### CLI 脚本
```bash
python seedance.py                    # 单镜头生成
python continuous_generation.py       # 连续多镜头生成
python concat_videos.py               # 拼接 outputs/ 目录
python concat_videos.py --dir "my_videos" --output "movie.mp4"  # 自定义
```

### 桌面客户端开发
```bash
# 后端（端口 8000）
cd backend && uvicorn main:app --reload --port 8000

# 前端（端口 3000）
cd client && npm run dev

# 或使用 Tauri 开发模式（同时启动前后端）
cd client && npm run tauri:dev
```

### 桌面客户端构建
```bash
cd client
npm run build           # 构建前端
npm run tauri:build     # 构建 Tauri 应用
```

### 后端测试
```bash
cd backend && pytest tests/ -v
```

## Key Parameters (generate_video)

| 参数 | 说明 | 可选值 |
|-----|------|-------|
| `mode` | 生成模式 | text2video, image2video_first, image2video_first_last, image2video_ref |
| `prompt` | 提示词 | 字符串 |
| `image_urls` | 图片 URL 列表 | 最多 4 张（参考图模式） |
| `ratio` | 宽高比 | 16:9, 9:16, 1:1, adaptive |
| `resolution` | 分辨率 | 720p, 1080p, 2k |
| `duration` | 时长(秒) | 图生视频仅支持特定值（如 5） |
| `frames` | 总帧数 | 与 duration 互斥 |
| `generate_audio` | 生成音频 | True/False |
| `seed` | 随机种子 | 相同种子+提示词生成类似结果 |

## Data Storage

桌面客户端数据存储在 `~/.seedance-client/`：
- `user_settings.json`: 用户设置（API Key, 输出目录等）
- `task_history.json`: 任务历史（最多 100 条，超出自动归档）
- `archive/`: 归档的旧任务
- `thumbnails/`: 视频缩略图
- `temp/`: 临时文件

## Notes

- 图生视频的 `duration` 仅支持特定秒数，其他值可能报错
- 参考图模式最多支持 4 张图片
- 连续生成依赖 `return_last_frame=True` 获取尾帧
- 桌面客户端使用 PyInstaller 打包 Python 后端为 sidecar 可执行文件
