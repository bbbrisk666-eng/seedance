# Seedance Desktop Client Design

## Overview

Build a desktop client application for Seedance video generation workflow, using Tauri framework with React frontend and Python backend.

## Architecture

### Technology Stack

- **Framework**: Tauri 2.x (Rust backend, lightweight ~10MB)
- **Frontend**: React 19 + TypeScript + Tailwind CSS + Vite
- **Backend**: Python FastAPI (Sidecar mode)
- **Python Bundling**: PyInstaller (creates standalone executable)
- **Storage**: Local JSON files with file locking

### System Diagram

```
┌─────────────────────────────────────────────────────────┐
│                    Tauri Desktop App                     │
├──────────────────────────┬──────────────────────────────┤
│      Frontend (React)    │      Backend (Python)        │
│                          │                              │
│  - Video generation UI   │  - FastAPI service           │
│  - Settings panel        │  - Task submission/query API │
│  - History task list     │  - Video download service    │
│  - Video preview         │  - Output directory management│
│  - Output dir config     │  - Task queue management     │
│    (top-right corner)    │                              │
├──────────────────────────┴──────────────────────────────┤
│              Local Storage (JSON)                       │
│              - task_history.json (max 100 items)        │
│              - user_settings.json                       │
│              - temp/ (auto cleanup after 24h)           │
├─────────────────────────────────────────────────────────┤
│              External API                               │
│              - Volcengine Seedance API                  │
└─────────────────────────────────────────────────────────┘
```

## Backend API Design

### FastAPI Service Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/generate` | POST | Submit video generation task |
| `/api/generate/batch` | POST | Submit batch generation (count > 1) |
| `/api/continuous` | POST | Continuous multi-shot generation |
| `/api/task/{task_id}` | GET | Query task status and progress |
| `/api/task/{task_id}` | DELETE | Delete a task record |
| `/api/task/{task_id}/cancel` | POST | Cancel running task |
| `/api/tasks` | GET | Get all historical tasks |
| `/api/video/{task_id}` | GET | Stream video for preview/download |
| `/api/thumbnail/{task_id}` | GET | Get video thumbnail (first frame) |
| `/api/settings` | GET | Get user settings |
| `/api/settings` | PUT | Update user settings |
| `/api/settings/validate` | POST | Validate API key and endpoint |
| `/api/concat` | POST | Concatenate multiple videos |
| `/api/upload` | POST | Upload local image/video/audio files |
| `/api/ffmpeg/check` | GET | Check FFmpeg installation status |

### Task Status Flow

```
pending → processing → succeeded | failed | cancelled
```

### Mode Name Mapping (Frontend ↔ Backend)

| Frontend Mode | Backend Mode |
|---------------|--------------|
| `text-to-video` | `text2video` |
| `all-around` | `all_ref` |
| `image-to-video` | `image2video_first` |
| `first-last-frame` | `image2video_first_last` |
| `image-reference` | `image2video_ref` |

Frontend sends frontend mode names; backend translates internally.

### Request/Response Models

**Generate Request:**
```json
{
  "mode": "text-to-video | all-around | image-to-video | first-last-frame | image-reference",
  "prompt": "string",
  "image_urls": ["url1", "url2"],
  "video_urls": ["url1"],
  "audio_urls": ["url1"],
  "ratio": "16:9 | 9:16 | 1:1 | 4:3 | 3:4 | 21:9 | adaptive",
  "resolution": "480p | 720p | 1080p | 2k",
  "duration": 5-15,
  "duration_mode": "seconds | smart",
  "frames": "number (optional, overrides duration)",
  "seed": 11,
  "generate_audio": true,
  "camera_fixed": false,
  "watermark": false,
  "return_last_frame": false,
  "count": 1
}
```

**Duration Constraints:**
- `text2video`: 4-15 seconds (smart mode: model decides)
- `image2video_first`: Only 5 seconds supported
- `image2video_first_last`: 4-15 seconds
- `image2video_ref`: 4-15 seconds
- `all_ref`: 4-15 seconds

**Smart Duration Mode:**
- When `duration_mode: "smart"`, backend lets API choose (4-15s range)
- Frontend shows tooltip explaining cost implications

**Batch Generation (`count > 1`):**
- Backend creates multiple tasks with same params but different seeds
- Returns array of task IDs
- Each task tracked independently in history

**Continuous Generation Request:**
```json
{
  "prompts": ["prompt1", "prompt2", "prompt3"],
  "initial_image_url": "url or null",
  "settings": { "ratio": "...", "resolution": "...", ... }
}
```

**Task Response:**
```json
{
  "task_id": "string",
  "status": "pending | processing | succeeded | failed | cancelled",
  "status_detail": "string (API status: submitted, queued, generating, etc.)",
  "prompt": "string",
  "mode": "string",
  "settings": { ... },
  "video_url": "string | null",
  "local_path": "string | null",
  "thumbnail_path": "string | null",
  "last_frame_path": "string | null (for continuous generation)",
  "created_at": "timestamp",
  "error": "string | null"
}
```

**Progress Tracking:**
- Backend polls Seedance API every 10 seconds
- Frontend shows status text, not percentage (API doesn't provide progress)
- Estimated time shown based on mode (text2video: ~2min, image2video: ~1min)

## Frontend Components

### Main Layout

1. **Left Sidebar (20%)** - History task list
2. **Main Area (80%)** - Video preview + Control panel

### Key Components

#### Settings Panel (Top-right Corner)
- Gear icon button
- Popover/dropdown on click
- **Output directory selector** (folder picker)
- **API Key input** (masked, with validation button)
- **Model endpoint ID input** (for custom endpoints)
- Model selection (seedance2.0 / seedance2.0 fast)
- FFmpeg status indicator (green/red dot)

#### Video Preview Area
- `<video>` element for playback
- Progress bar with time display
- Volume control
- Fullscreen toggle
- Download button
- Placeholder when no video

#### Control Panel (Bottom)
- Prompt input textarea (with @ reference syntax hint)
- Media upload area (image/video/audio) - drag & drop supported
- Mode selection dropdown (5 modes)
- Settings popover (ratio, resolution, duration, count)
  - Duration slider (4-15s) or smart toggle
  - Count slider (1-5) for batch generation
- Audio toggle button
- Generate button (shows estimated time)

#### History Task List
- Task title (first 20 chars of prompt)
- Task time (relative: "10分钟前")
- Task status badge (color coded)
- Preview thumbnail (video first frame)
- Click to preview video
- Delete action (with confirmation)
- Retry action (for failed tasks)
- Max 100 items shown (older auto-archived)

## Data Storage

### Directory Structure

```
~/.seedance-client/
├── task_history.json      # Task records (max 100)
├── user_settings.json     # User preferences
├── thumbnails/            # Video thumbnails cache
├── last_frames/           # Last frames for continuous gen
└── temp/                  # Temporary uploads (cleaned after 24h)
```

### File Locking Strategy

Use `portalocker` library for safe concurrent JSON access:
- Read: acquire shared lock
- Write: acquire exclusive lock
- Timeout: 5 seconds, then fail gracefully

### Cleanup Policy

- **task_history.json**: Keep last 100 tasks, archive older to `archive/`
- **temp/**: Delete files older than 24 hours on startup
- **thumbnails/**: Keep thumbnails for active tasks only

### task_history.json Schema

```json
{
  "version": "1.0",
  "tasks": [
    {
      "id": "task_uuid",
      "status": "succeeded",
      "prompt": "...",
      "mode": "text2video",
      "settings": { "ratio": "16:9", ... },
      "video_url": "https://...",
      "local_path": "/user/output/task_uuid.mp4",
      "thumbnail_path": "~/.seedance-client/thumbnails/task_uuid.jpg",
      "created_at": "2026-04-09T10:00:00Z",
      "completed_at": "2026-04-09T10:02:30Z",
      "error": null
    }
  ]
}
```

### user_settings.json Schema

```json
{
  "version": "1.0",
  "output_directory": "/Users/brisk/Videos/Seedance",
  "api_key": "ARK_API_KEY value",
  "model_endpoint_id": "ep-20260407211329-bcmm4",
  "default_model": "seedance2.0",
  "default_ratio": "16:9",
  "default_resolution": "720p",
  "default_duration_mode": "seconds",
  "default_duration": 10,
  "default_generate_audio": true,
  "language": "zh-CN"
}
```

## Tauri Configuration

### Sidecar Setup

Python FastAPI service runs as Tauri sidecar:
- Built with PyInstaller: `pyinstaller --onefile backend.py`
- Binary placed in `src-tauri/binaries/`
- Started automatically on app launch
- Dynamic port allocation (find available port 8000-8999)
- Port communicated to frontend via Tauri event

### Sidecar Lifecycle

1. **Startup**: Tauri spawns Python process, waits for HTTP ready
2. **Health Check**: Ping `/api/health` every 30 seconds
3. **Crash Recovery**: Restart sidecar if health check fails 3 times
4. **Shutdown**: Graceful shutdown via `/api/shutdown` endpoint

### Permissions

- File system access (read/write for output directory)
- Network access (for Seedance API)
- Shell execution (for FFmpeg concat)
- Dialog (folder picker)

## Error Handling

### Backend Errors

| Error | Handling |
|-------|----------|
| API key missing | Return 401, frontend shows settings dialog |
| Invalid endpoint | Return 400, frontend shows error message |
| Network failure | Retry 3 times with exponential backoff (1s, 2s, 4s) |
| Task failed | Store error message, allow retry |
| FFmpeg missing | `/api/ffmpeg/check` returns false, frontend shows install guide |
| Rate limit exceeded | Queue task, process when slot available |

### Concurrent Task Limits

- Max 3 concurrent tasks (Seedance API limit)
- Queue additional tasks, process when slot available
- Frontend shows queue position

### Frontend Errors

| Error | Handling |
|-------|----------|
| Video load failure | Show placeholder image, offer re-download |
| Invalid media format | Show format requirements popup |
| Parameters validation error | Highlight invalid field, show tooltip |
| Sidecar not responding | Show "Service unavailable" overlay, retry button |

## Implementation Order

### Phase 1: Backend Foundation
1. Create FastAPI service with core endpoints
2. Implement task submission and polling
3. Add JSON storage with file locking
4. Add settings management (API key, endpoint)

### Phase 2: Frontend Integration
5. Setup Tauri project structure
6. Integrate existing React frontend
7. Remove Gemini API references
8. Connect frontend to local API endpoints
9. Implement mode name translation

### Phase 3: Sidecar Configuration
10. Build Python with PyInstaller
11. Configure Tauri sidecar
12. Add port discovery mechanism
13. Add health check and crash recovery

### Phase 4: Core Features
14. Settings panel (top-right corner)
15. Video preview with playback controls
16. History task list with thumbnails
17. Task cancellation

### Phase 5: Advanced Features
18. Batch generation (count > 1)
19. Continuous multi-shot generation
20. Video concatenation
21. FFmpeg integration check

### Phase 6: Polish & Packaging
22. Error handling refinement
23. UI polish and animations
24. Testing (manual functional tests)
25. Build installers (macOS .dmg, Windows .exe)