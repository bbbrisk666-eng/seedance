# Seedance Desktop Client Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Tauri desktop client for Seedance video generation with React frontend and Python FastAPI backend.

**Architecture:** Tauri app with Sidecar Python service. Frontend (React) communicates with backend via HTTP API on localhost. Python wraps Seedance API for video generation. Local JSON files store task history and settings.

**Tech Stack:** Tauri 2.x, React 19, TypeScript, Tailwind CSS, Vite, Python FastAPI, PyInstaller

---

## File Structure

```
seedance-client/
├── src-tauri/                    # Tauri Rust backend
│   ├── src/
│   │   ├── main.rs               # App entry, sidecar spawn
│   │   └── lib.rs                # Tauri commands
│   ├── binaries/
│   │   └── seedance-backend-{target}  # PyInstaller binary
│   ├── tauri.conf.json           # Tauri config
│   └── Cargo.toml
│
├── src/                          # React frontend
│   ├── main.tsx                  # Entry point
│   ├── App.tsx                   # Main app (from existing)
│   ├── components/
│   │   ├── ui/                   # UI primitives (from existing)
│   │   ├── SettingsPanel.tsx     # Top-right settings
│   │   ├── VideoPreview.tsx      # Video player
│   │   ├── ControlPanel.tsx      # Generation controls
│   │   ├── HistoryList.tsx       # Task history sidebar
│   │   └── TaskItem.tsx          # Single task card
│   ├── hooks/
│   │   ├── useApi.ts             # API client hook
│   │   ├── useTasks.ts           # Task management hook
│   │   └── useSettings.ts        # Settings hook
│   ├── lib/
│   │   ├── api.ts                # API client
│   │   ├── utils.ts              # Utilities (from existing)
│   │   └── modeMapping.ts        # Frontend-backend mode translation
│   └── index.css                 # Global styles (from existing)
│
├── backend/                      # Python FastAPI
│   ├── main.py                   # FastAPI app entry
│   ├── api/
│   │   ├── __init__.py
│   │   ├── routes.py             # API endpoints
│   │   ├── models.py             # Pydantic models
│   │   └── dependencies.py       # Shared dependencies
│   ├── services/
│   │   ├── __init__.py
│   │   ├── generator.py          # Video generation (wraps seedance.py)
│   │   ├── storage.py            # JSON file operations
│   │   ├── downloader.py         # Video download service
│   │   └── concat.py             # FFmpeg video concat
│   ├── utils/
│   │   ├── __init__.py
│   │   ├── file_lock.py          # Portalocker wrapper
│   │   ├── cleanup.py            # Temp file cleanup
│   │   └── thumbnail.py          # Video thumbnail extraction
│   ├── requirements.txt
│   └── build.spec                # PyInstaller spec
│
├── tests/
│   ├── backend/
│   │   ├── test_routes.py
│   │   ├── test_generator.py
│   │   └── test_storage.py
│   └── frontend/
│       └── App.test.tsx
│
├── package.json
├── vite.config.ts
├── tsconfig.json
├── index.html
└── README.md
```

---

## Phase 1: Backend Foundation

### Task 1: Setup Python Project Structure

**Files:**
- Create: `backend/requirements.txt`
- Create: `backend/main.py`
- Create: `backend/api/__init__.py`
- Create: `backend/services/__init__.py`
- Create: `backend/utils/__init__.py`

- [ ] **Step 1: Create requirements.txt**

```txt
fastapi==0.115.0
uvicorn==0.30.6
pydantic==2.9.0
volcengine-python-sdk[ark]==1.0.0
requests==2.32.3
portalocker==2.10.1
python-multipart==0.0.9
```

- [ ] **Step 2: Create basic FastAPI app**

`backend/main.py`:
```python
import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="Seedance Client Backend", version="1.0.0")

# CORS for frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "tauri://localhost"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/api/health")
async def health_check():
    return {"status": "ok", "version": "1.0.0"}

@app.on_event("startup")
async def startup():
    # Ensure storage directory exists
    storage_dir = os.path.expanduser("~/.seedance-client")
    os.makedirs(storage_dir, exist_ok=True)
    os.makedirs(os.path.join(storage_dir, "temp"), exist_ok=True)
    os.makedirs(os.path.join(storage_dir, "thumbnails"), exist_ok=True)
```

- [ ] **Step 3: Create empty init files**

```bash
touch backend/api/__init__.py backend/services/__init__.py backend/utils/__init__.py
```

- [ ] **Step 4: Test backend startup**

```bash
cd backend && pip install -r requirements.txt
python -c "from main import app; print('Import OK')"
uvicorn main:app --port 8000 &
curl http://localhost:8000/api/health
# Expected: {"status": "ok", "version": "1.0.0"}
```

- [ ] **Step 5: Commit**

```bash
git add backend/
git commit -m "feat: setup Python backend project structure"
```

---

### Task 2: Define API Models

**Files:**
- Create: `backend/api/models.py`

- [ ] **Step 1: Write Pydantic models**

`backend/api/models.py`:
```python
from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime
from enum import Enum

class GenerationMode(str, Enum):
    TEXT_TO_VIDEO = "text-to-video"
    ALL_AROUND = "all-around"
    IMAGE_TO_VIDEO = "image-to-video"
    FIRST_LAST_FRAME = "first-last-frame"
    IMAGE_REFERENCE = "image-reference"

class DurationMode(str, Enum):
    SECONDS = "seconds"
    SMART = "smart"

class VideoRatio(str, Enum):
    RATIO_21_9 = "21:9"
    RATIO_16_9 = "16:9"
    RATIO_4_3 = "4:3"
    RATIO_1_1 = "1:1"
    RATIO_3_4 = "3:4"
    RATIO_9_16 = "9:16"
    ADAPTIVE = "adaptive"

class Resolution(str, Enum):
    RES_480P = "480p"
    RES_720P = "720p"
    RES_1080P = "1080p"
    RES_2K = "2k"

class TaskStatus(str, Enum):
    PENDING = "pending"
    PROCESSING = "processing"
    SUCCEEDED = "succeeded"
    FAILED = "failed"
    CANCELLED = "cancelled"

class GenerateRequest(BaseModel):
    mode: GenerationMode
    prompt: str
    image_urls: Optional[List[str]] = []
    video_urls: Optional[List[str]] = []
    audio_urls: Optional[List[str]] = []
    ratio: VideoRatio = VideoRatio.RATIO_16_9
    resolution: Resolution = Resolution.RES_720P
    duration: int = Field(default=10, ge=4, le=15)
    duration_mode: DurationMode = DurationMode.SECONDS
    frames: Optional[int] = None
    seed: int = 11
    generate_audio: bool = True
    camera_fixed: bool = False
    watermark: bool = False
    return_last_frame: bool = False
    count: int = Field(default=1, ge=1, le=5)

class ContinuousGenerateRequest(BaseModel):
    prompts: List[str]
    initial_image_url: Optional[str] = None
    ratio: VideoRatio = VideoRatio.RATIO_16_9
    resolution: Resolution = Resolution.RES_720P
    duration: int = Field(default=10, ge=4, le=15)
    generate_audio: bool = True
    camera_fixed: bool = False
    watermark: bool = False

class TaskResponse(BaseModel):
    task_id: str
    status: TaskStatus
    status_detail: Optional[str] = None
    prompt: str
    mode: str
    settings: dict
    video_url: Optional[str] = None
    local_path: Optional[str] = None
    thumbnail_path: Optional[str] = None
    last_frame_path: Optional[str] = None
    created_at: datetime
    completed_at: Optional[datetime] = None
    error: Optional[str] = None

class SettingsModel(BaseModel):
    output_directory: str = "~/Videos/Seedance"
    api_key: str = ""
    model_endpoint_id: str = ""
    default_model: str = "seedance2.0"
    default_ratio: str = "16:9"
    default_resolution: str = "720p"
    default_duration_mode: str = "seconds"
    default_duration: int = 10
    default_generate_audio: bool = True
    language: str = "zh-CN"

class ValidateApiKeyRequest(BaseModel):
    api_key: str
    model_endpoint_id: str

class ValidateApiKeyResponse(BaseModel):
    valid: bool
    error: Optional[str] = None
```

- [ ] **Step 2: Test model validation**

```python
# Run inline test
from api.models import GenerateRequest, GenerationMode

req = GenerateRequest(mode=GenerationMode.TEXT_TO_VIDEO, prompt="test")
assert req.duration == 10
assert req.count == 1

# Invalid duration should fail
try:
    GenerateRequest(mode=GenerationMode.TEXT_TO_VIDEO, prompt="test", duration=3)
except:
    print("Validation OK - duration too short rejected")
```

- [ ] **Step 3: Commit**

```bash
git add backend/api/models.py
git commit -m "feat: define API Pydantic models"
```

---

### Task 3: Implement JSON Storage Service

**Files:**
- Create: `backend/utils/file_lock.py`
- Create: `backend/services/storage.py`
- Test: `tests/backend/test_storage.py`

- [ ] **Step 1: Write failing test**

`tests/backend/test_storage.py`:
```python
import os
import json
import tempfile
from services.storage import StorageService

def test_save_and_load_settings():
    with tempfile.TemporaryDirectory() as tmpdir:
        storage = StorageService(tmpdir)
        settings = {"output_directory": "/test/path"}
        storage.save_settings(settings)
        loaded = storage.load_settings()
        assert loaded["output_directory"] == "/test/path"

def test_add_task():
    with tempfile.TemporaryDirectory() as tmpdir:
        storage = StorageService(tmpdir)
        task = {
            "id": "test-123",
            "status": "pending",
            "prompt": "test prompt",
            "created_at": "2026-04-09T10:00:00Z"
        }
        storage.add_task(task)
        tasks = storage.load_tasks()
        assert len(tasks["tasks"]) == 1
        assert tasks["tasks"][0]["id"] == "test-123"

def test_max_100_tasks():
    with tempfile.TemporaryDirectory() as tmpdir:
        storage = StorageService(tmpdir)
        for i in range(105):
            storage.add_task({"id": f"task-{i}", "status": "succeeded", "prompt": "p", "created_at": "2026-04-09T10:00:00Z"})
        tasks = storage.load_tasks()
        assert len(tasks["tasks"]) == 100
```

- [ ] **Step 2: Run tests to verify failure**

```bash
cd backend && pytest tests/backend/test_storage.py -v
# Expected: FAIL - StorageService not defined
```

- [ ] **Step 3: Implement file lock utility**

`backend/utils/file_lock.py`:
```python
import portalocker
import os
from typing import IO
from contextlib import contextmanager

@contextmanager
def locked_file(filepath: str, mode: str = "r", timeout: int = 5):
    """Open file with portalocker for safe concurrent access."""
    file = None
    try:
        lock_type = portalocker.LOCK_SH if mode == "r" else portalocker.LOCK_EX
        file = open(filepath, mode)
        portalocker.lock(file, lock_type, timeout=timeout)
        yield file
    finally:
        if file:
            portalocker.unlock(file)
            file.close()
```

- [ ] **Step 4: Implement storage service**

`backend/services/storage.py`:
```python
import os
import json
from datetime import datetime
from typing import Dict, Any
from utils.file_lock import locked_file

STORAGE_VERSION = "1.0"
MAX_TASKS = 100

class StorageService:
    def __init__(self, storage_dir: str = None):
        if storage_dir is None:
            storage_dir = os.path.expanduser("~/.seedance-client")
        self.storage_dir = storage_dir
        self.settings_file = os.path.join(storage_dir, "user_settings.json")
        self.tasks_file = os.path.join(storage_dir, "task_history.json")
        os.makedirs(storage_dir, exist_ok=True)

    def _init_empty_tasks(self) -> Dict:
        return {"version": STORAGE_VERSION, "tasks": []}

    def _init_empty_settings(self) -> Dict:
        return {
            "version": STORAGE_VERSION,
            "output_directory": "~/Videos/Seedance",
            "api_key": "",
            "model_endpoint_id": "",
            "default_model": "seedance2.0",
            "default_ratio": "16:9",
            "default_resolution": "720p",
            "default_duration_mode": "seconds",
            "default_duration": 10,
            "default_generate_audio": True,
            "language": "zh-CN"
        }

    def load_settings(self) -> Dict[str, Any]:
        if not os.path.exists(self.settings_file):
            return self._init_empty_settings()
        with locked_file(self.settings_file, "r") as f:
            return json.load(f)

    def save_settings(self, settings: Dict[str, Any]):
        settings["version"] = STORAGE_VERSION
        with locked_file(self.settings_file, "w") as f:
            json.dump(settings, f, indent=2)

    def load_tasks(self) -> Dict[str, Any]:
        if not os.path.exists(self.tasks_file):
            return self._init_empty_tasks()
        with locked_file(self.tasks_file, "r") as f:
            return json.load(f)

    def add_task(self, task: Dict[str, Any]):
        data = self.load_tasks()
        data["tasks"].append(task)
        # Keep only last 100 tasks
        if len(data["tasks"]) > MAX_TASKS:
            data["tasks"] = data["tasks"][-MAX_TASKS:]
        with locked_file(self.tasks_file, "w") as f:
            json.dump(data, f, indent=2)

    def update_task(self, task_id: str, updates: Dict[str, Any]):
        data = self.load_tasks()
        for task in data["tasks"]:
            if task["id"] == task_id:
                task.update(updates)
                break
        with locked_file(self.tasks_file, "w") as f:
            json.dump(data, f, indent=2)

    def delete_task(self, task_id: str):
        data = self.load_tasks()
        data["tasks"] = [t for t in data["tasks"] if t["id"] != task_id]
        with locked_file(self.tasks_file, "w") as f:
            json.dump(data, f, indent=2)

    def get_task(self, task_id: str) -> Dict[str, Any]:
        data = self.load_tasks()
        for task in data["tasks"]:
            if task["id"] == task_id:
                return task
        return None
```

- [ ] **Step 5: Run tests to verify pass**

```bash
cd backend && pytest tests/backend/test_storage.py -v
# Expected: PASS all tests
```

- [ ] **Step 6: Commit**

```bash
git add backend/utils/file_lock.py backend/services/storage.py tests/backend/test_storage.py
git commit -m "feat: implement JSON storage with file locking"
```

---

### Task 4: Implement Video Generation Service

**Files:**
- Create: `backend/services/generator.py`
- Test: `tests/backend/test_generator.py`

- [ ] **Step 1: Write failing test**

`tests/backend/test_generator.py`:
```python
from services.generator import GeneratorService, translate_mode

def test_mode_translation():
    assert translate_mode("text-to-video") == "text2video"
    assert translate_mode("all-around") == "all_ref"
    assert translate_mode("image-to-video") == "image2video_first"
    assert translate_mode("first-last-frame") == "image2video_first_last"
    assert translate_mode("image-reference") == "image2video_ref"

def test_build_content_text2video():
    svc = GeneratorService(api_key="test", model_id="test")
    content = svc._build_content("text2video", "a sunset", [], [], [])
    assert len(content) == 1
    assert content[0]["type"] == "text"
    assert content[0]["text"] == "a sunset"
```

- [ ] **Step 2: Run test to verify failure**

```bash
cd backend && pytest tests/backend/test_generator.py -v
# Expected: FAIL - GeneratorService not defined
```

- [ ] **Step 3: Implement generator service**

`backend/services/generator.py`:
```python
import os
import uuid
import asyncio
from typing import List, Dict, Optional
from volcenginesdkarkruntime import Ark

MODE_MAPPING = {
    "text-to-video": "text2video",
    "all-around": "all_ref",
    "image-to-video": "image2video_first",
    "first-last-frame": "image2video_first_last",
    "image-reference": "image2video_ref",
}

def translate_mode(frontend_mode: str) -> str:
    return MODE_MAPPING.get(frontend_mode, frontend_mode)

class GeneratorService:
    def __init__(self, api_key: str, model_id: str):
        self.api_key = api_key
        self.model_id = model_id
        self.client = Ark(
            base_url="https://ark.cn-beijing.volces.com/api/v3",
            api_key=api_key
        )

    def _build_content(
        self,
        backend_mode: str,
        prompt: str,
        image_urls: List[str],
        video_urls: List[str],
        audio_urls: List[str]
    ) -> List[Dict]:
        """Build content array for API request."""
        content = [{"type": "text", "text": prompt}]

        if backend_mode == "text2video":
            pass  # Only prompt

        elif backend_mode == "image2video_first":
            if image_urls:
                content.append({
                    "type": "image_url",
                    "image_url": {"url": image_urls[0]}
                })

        elif backend_mode == "image2video_first_last":
            if len(image_urls) >= 2:
                content.append({
                    "type": "image_url",
                    "image_url": {"url": image_urls[0]},
                    "role": "first_frame"
                })
                content.append({
                    "type": "image_url",
                    "image_url": {"url": image_urls[1]},
                    "role": "last_frame"
                })

        elif backend_mode == "image2video_ref":
            for url in image_urls[:4]:
                content.append({
                    "type": "image_url",
                    "image_url": {"url": url},
                    "role": "reference_image"
                })

        elif backend_mode == "all_ref":
            for url in image_urls[:4]:
                content.append({
                    "type": "image_url",
                    "image_url": {"url": url},
                    "role": "reference_image"
                })
            for url in video_urls:
                content.append({
                    "type": "video_url",
                    "video_url": {"url": url},
                    "role": "reference_video"
                })
            for url in audio_urls:
                content.append({
                    "type": "audio_url",
                    "audio_url": {"url": url},
                    "role": "reference_audio"
                })

        return content

    async def submit_task(
        self,
        frontend_mode: str,
        prompt: str,
        image_urls: List[str],
        video_urls: List[str],
        audio_urls: List[str],
        ratio: str,
        resolution: str,
        duration: int,
        frames: Optional[int],
        seed: int,
        generate_audio: bool,
        camera_fixed: bool,
        watermark: bool,
    ) -> str:
        """Submit generation task, return task_id."""
        backend_mode = translate_mode(frontend_mode)
        content = self._build_content(
            backend_mode, prompt, image_urls, video_urls, audio_urls
        )

        request_kwargs = {
            "model": self.model_id,
            "content": content,
            "ratio": ratio,
            "resolution": resolution,
            "seed": seed,
            "camera_fixed": camera_fixed,
            "watermark": watermark,
            "generate_audio": generate_audio,
        }

        if frames is not None:
            request_kwargs["frames"] = frames
        else:
            request_kwargs["duration"] = duration

        result = self.client.content_generation.tasks.create(**request_kwargs)
        return result.id

    async def poll_task(self, task_id: str) -> Dict:
        """Poll task status, return status dict."""
        result = self.client.content_generation.tasks.get(task_id=task_id)
        return {
            "status": result.status,
            "video_url": result.content.video_url if result.status == "succeeded" else None,
            "error": result.error.message if result.error else None,
        }
```

- [ ] **Step 4: Run tests to verify pass**

```bash
cd backend && pytest tests/backend/test_generator.py -v
# Expected: PASS
```

- [ ] **Step 5: Commit**

```bash
git add backend/services/generator.py tests/backend/test_generator.py
git commit -m "feat: implement video generation service with mode translation"
```

---

### Task 5: Implement API Routes

**Files:**
- Create: `backend/api/routes.py`
- Create: `backend/api/dependencies.py`
- Modify: `backend/main.py`

- [ ] **Step 1: Create dependencies module**

`backend/api/dependencies.py`:
```python
import os
from services.storage import StorageService
from services.generator import GeneratorService

def get_storage() -> StorageService:
    return StorageService()

def get_generator(storage: StorageService = None) -> GeneratorService:
    if storage is None:
        storage = get_storage()
    settings = storage.load_settings()
    api_key = settings.get("api_key") or os.getenv("ARK_API_KEY", "")
    model_id = settings.get("model_endpoint_id") or "ep-20260407211329-bcmm4"
    return GeneratorService(api_key, model_id)
```

- [ ] **Step 2: Implement API routes**

`backend/api/routes.py`:
```python
import uuid
import asyncio
from datetime import datetime
from fastapi import APIRouter, HTTPException, Depends, BackgroundTasks
from fastapi.responses import FileResponse
from api.models import (
    GenerateRequest, TaskResponse, SettingsModel,
    ValidateApiKeyRequest, ValidateApiKeyResponse,
    ContinuousGenerateRequest, TaskStatus
)
from api.dependencies import get_storage, get_generator
from services.storage import StorageService
from services.generator import GeneratorService

router = APIRouter()

@router.get("/settings")
async def get_settings(storage: StorageService = Depends(get_storage)):
    return storage.load_settings()

@router.put("/settings")
async def update_settings(
    settings: SettingsModel,
    storage: StorageService = Depends(get_storage)
):
    storage.save_settings(settings.dict())
    return {"success": True}

@router.post("/settings/validate")
async def validate_api_key(
    req: ValidateApiKeyRequest,
    generator: GeneratorService = Depends(get_generator)
):
    # Quick validation by checking API connectivity
    try:
        # This would normally test with a simple API call
        # For now, just check if key format looks valid
        if len(req.api_key) < 10:
            return ValidateApiKeyResponse(valid=False, error="API key too short")
        return ValidateApiKeyResponse(valid=True)
    except Exception as e:
        return ValidateApiKeyResponse(valid=False, error=str(e))

@router.post("/generate")
async def generate_video(
    req: GenerateRequest,
    background_tasks: BackgroundTasks,
    storage: StorageService = Depends(get_storage),
    generator: GeneratorService = Depends(get_generator),
):
    task_id = str(uuid.uuid4())

    # Create task record
    task = {
        "id": task_id,
        "status": TaskStatus.PENDING.value,
        "prompt": req.prompt,
        "mode": req.mode.value,
        "settings": req.dict(exclude={"prompt", "mode"}),
        "created_at": datetime.utcnow().isoformat(),
    }
    storage.add_task(task)

    # Start background generation
    background_tasks.add_task(
        process_generation_task,
        task_id, req, storage, generator
    )

    # Handle batch generation (count > 1)
    task_ids = [task_id]
    if req.count > 1:
        for i in range(1, req.count):
            batch_task_id = str(uuid.uuid4())
            batch_task = task.copy()
            batch_task["id"] = batch_task_id
            batch_task["settings"]["seed"] = req.seed + i  # Different seed
            storage.add_task(batch_task)
            background_tasks.add_task(
                process_generation_task,
                batch_task_id, req, storage, generator
            )
            task_ids.append(batch_task_id)

    return {"task_ids": task_ids}

async def process_generation_task(
    task_id: str,
    req: GenerateRequest,
    storage: StorageService,
    generator: GeneratorService,
):
    """Background task to poll generation status."""
    try:
        storage.update_task(task_id, {"status": TaskStatus.PROCESSING.value})

        # Submit to API
        api_task_id = await generator.submit_task(
            frontend_mode=req.mode.value,
            prompt=req.prompt,
            image_urls=req.image_urls or [],
            video_urls=req.video_urls or [],
            audio_urls=req.audio_urls or [],
            ratio=req.ratio.value,
            resolution=req.resolution.value,
            duration=req.duration,
            frames=req.frames,
            seed=req.seed,
            generate_audio=req.generate_audio,
            camera_fixed=req.camera_fixed,
            watermark=req.watermark,
        )

        # Poll until complete
        while True:
            result = await generator.poll_task(api_task_id)
            storage.update_task(task_id, {
                "status_detail": result["status"],
            })

            if result["status"] == "succeeded":
                storage.update_task(task_id, {
                    "status": TaskStatus.SUCCEEDED.value,
                    "video_url": result["video_url"],
                    "completed_at": datetime.utcnow().isoformat(),
                })
                break
            elif result["status"] in ["failed", "cancelled"]:
                storage.update_task(task_id, {
                    "status": TaskStatus.FAILED.value,
                    "error": result["error"],
                    "completed_at": datetime.utcnow().isoformat(),
                })
                break

            await asyncio.sleep(10)  # Poll every 10 seconds

    except Exception as e:
        storage.update_task(task_id, {
            "status": TaskStatus.FAILED.value,
            "error": str(e),
            "completed_at": datetime.utcnow().isoformat(),
        })

@router.get("/tasks")
async def list_tasks(storage: StorageService = Depends(get_storage)):
    data = storage.load_tasks()
    return data["tasks"]

@router.get("/task/{task_id}")
async def get_task(
    task_id: str,
    storage: StorageService = Depends(get_storage)
):
    task = storage.get_task(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    return task

@router.delete("/task/{task_id}")
async def delete_task(
    task_id: str,
    storage: StorageService = Depends(get_storage)
):
    storage.delete_task(task_id)
    return {"success": True}

@router.post("/task/{task_id}/cancel")
async def cancel_task(task_id: str):
    # Note: Seedance API doesn't support cancellation
    # We just mark it locally
    storage = get_storage()
    task = storage.get_task(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    if task["status"] not in ["pending", "processing"]:
        raise HTTPException(status_code=400, detail="Task already completed")
    storage.update_task(task_id, {"status": TaskStatus.CANCELLED.value})
    return {"success": True}

@router.get("/ffmpeg/check")
async def check_ffmpeg():
    import shutil
    has_ffmpeg = shutil.which("ffmpeg") is not None
    return {"installed": has_ffmpeg}

@router.post("/continuous")
async def continuous_generation(
    req: ContinuousGenerateRequest,
    background_tasks: BackgroundTasks,
    storage: StorageService = Depends(get_storage),
    generator: GeneratorService = Depends(get_generator),
):
    """Submit continuous multi-shot generation tasks."""
    task_ids = []
    last_frame_url = req.initial_image_url

    for i, prompt in enumerate(req.prompts):
        task_id = str(uuid.uuid4())
        image_urls = [last_frame_url] if last_frame_url else []

        task = {
            "id": task_id,
            "status": TaskStatus.PENDING.value,
            "prompt": prompt,
            "mode": "image2video_first",  # Use first-frame mode after first shot
            "settings": {
                "ratio": req.ratio.value,
                "resolution": req.resolution.value,
                "duration": req.duration,
                "generate_audio": req.generate_audio,
                "camera_fixed": req.camera_fixed,
                "watermark": req.watermark,
                "return_last_frame": True,
                "continuous_index": i,
            },
            "created_at": datetime.utcnow().isoformat(),
        }
        storage.add_task(task)
        task_ids.append(task_id)

        # Start background generation
        background_tasks.add_task(
            process_continuous_task,
            task_id, prompt, image_urls, req, storage, generator
        )

    return {"task_ids": task_ids}

@router.get("/video/{task_id}")
async def get_video(task_id: str, storage: StorageService = Depends(get_storage)):
    """Stream video file for preview/download."""
    import os
    task = storage.get_task(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    local_path = task.get("local_path")
    if not local_path or not os.path.exists(local_path):
        raise HTTPException(status_code=404, detail="Video file not found")

    return FileResponse(local_path, media_type="video/mp4", filename=f"{task_id}.mp4")

@router.get("/thumbnail/{task_id}")
async def get_thumbnail(task_id: str, storage: StorageService = Depends(get_storage)):
    """Get video thumbnail."""
    import os
    task = storage.get_task(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    thumbnail_path = task.get("thumbnail_path")
    if not thumbnail_path or not os.path.exists(thumbnail_path):
        raise HTTPException(status_code=404, detail="Thumbnail not found")

    return FileResponse(thumbnail_path, media_type="image/jpeg")

@router.post("/concat")
async def concat_videos(
    task_ids: List[str],
    output_name: str = "concat_output.mp4",
    storage: StorageService = Depends(get_storage),
):
    """Concatenate multiple videos using FFmpeg."""
    from services.concat import ConcatService
    concat_service = ConcatService(storage)

    try:
        result = await concat_service.concat_videos(task_ids, output_name)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
```

- [ ] **Step 3: Integrate routes into main app**

Modify `backend/main.py`, add after the app definition:
```python
from api.routes import router

app.include_router(router, prefix="/api")
```

- [ ] **Step 4: Test API endpoints**

```bash
cd backend && uvicorn main:app --port 8000 &
curl http://localhost:8000/api/settings
# Expected: JSON with default settings

curl -X PUT http://localhost:8000/api/settings -H "Content-Type: application/json" -d '{"output_directory":"/test"}'
# Expected: {"success": true}

curl http://localhost:8000/api/ffmpeg/check
# Expected: {"installed": true}
```

- [ ] **Step 5: Commit**

```bash
git add backend/api/routes.py backend/api/dependencies.py backend/main.py
git commit -m "feat: implement API routes for generation and settings"
```

---

### Task 5b: Implement Backend Services

**Files:**
- Create: `backend/services/downloader.py`
- Create: `backend/services/concat.py`
- Create: `backend/utils/cleanup.py`
- Create: `backend/utils/thumbnail.py`
- Create: `tests/backend/conftest.py`

- [ ] **Step 1: Create pytest conftest.py**

`tests/backend/conftest.py`:
```python
import sys
import os

# Add backend to path for imports
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '../..'))
```

- [ ] **Step 2: Create video downloader service**

`backend/services/downloader.py`:
```python
import os
import requests
from typing import Optional

class DownloaderService:
    def __init__(self, storage_dir: str = None):
        if storage_dir is None:
            storage_dir = os.path.expanduser("~/.seedance-client")
        self.storage_dir = storage_dir
        os.makedirs(storage_dir, exist_ok=True)

    def download_video(self, video_url: str, task_id: str, output_dir: str = None) -> Optional[str]:
        """Download video from URL to local file."""
        if output_dir is None:
            output_dir = self.storage_dir

        os.makedirs(output_dir, exist_ok=True)
        file_path = os.path.join(output_dir, f"{task_id}.mp4")

        try:
            response = requests.get(video_url, stream=True, timeout=300)
            response.raise_for_status()

            with open(file_path, 'wb') as f:
                for chunk in response.iter_content(chunk_size=8192):
                    f.write(chunk)

            return file_path
        except Exception as e:
            print(f"Download failed: {e}")
            if os.path.exists(file_path):
                os.remove(file_path)
            return None
```

- [ ] **Step 3: Create FFmpeg concat service**

`backend/services/concat.py`:
```python
import os
import subprocess
import shutil
from typing import List

class ConcatService:
    def __init__(self, storage_dir: str = None):
        if storage_dir is None:
            storage_dir = os.path.expanduser("~/.seedance-client")
        self.storage_dir = storage_dir
        self.temp_dir = os.path.join(storage_dir, "temp")
        os.makedirs(self.temp_dir, exist_ok=True)

    def check_ffmpeg(self) -> bool:
        return shutil.which("ffmpeg") is not None

    async def concat_videos(self, task_ids: List[str], output_name: str, storage_service=None) -> dict:
        """Concatenate videos using FFmpeg concat demuxer."""
        if not self.check_ffmpeg():
            raise RuntimeError("FFmpeg not installed")

        video_paths = []
        for task_id in task_ids:
            if storage_service:
                task = storage_service.get_task(task_id)
                if task and task.get("local_path") and os.path.exists(task["local_path"]):
                    video_paths.append(task["local_path"])
                else:
                    raise ValueError(f"Video not found for task {task_id}")

        concat_file = os.path.join(self.temp_dir, "concat_list.txt")
        with open(concat_file, 'w') as f:
            for path in video_paths:
                f.write(f"file '{path}'\n")

        output_path = os.path.join(self.storage_dir, output_name)
        cmd = ['ffmpeg', '-y', '-f', 'concat', '-safe', '0', '-i', concat_file, '-c', 'copy', output_path]

        try:
            subprocess.run(cmd, check=True, capture_output=True)
            return {"success": True, "output_path": output_path}
        except subprocess.CalledProcessError as e:
            raise RuntimeError(f"FFmpeg concat failed: {e.stderr.decode()}")
        finally:
            if os.path.exists(concat_file):
                os.remove(concat_file)
```

- [ ] **Step 4: Create cleanup utility**

`backend/utils/cleanup.py`:
```python
import os
import time
import json

class CleanupService:
    def __init__(self, storage_dir: str = None):
        if storage_dir is None:
            storage_dir = os.path.expanduser("~/.seedance-client")
        self.storage_dir = storage_dir
        self.temp_dir = os.path.join(storage_dir, "temp")

    def cleanup_old_files(self, max_age_hours: int = 24):
        """Delete temp files older than max_age_hours."""
        if not os.path.exists(self.temp_dir):
            return {"cleaned": 0}

        cutoff = time.time() - (max_age_hours * 3600)
        cleaned = 0

        for filename in os.listdir(self.temp_dir):
            filepath = os.path.join(self.temp_dir, filename)
            if os.path.isfile(filepath) and os.path.getmtime(filepath) < cutoff:
                os.remove(filepath)
                cleaned += 1

        return {"cleaned": cleaned}
```

- [ ] **Step 5: Create thumbnail utility**

`backend/utils/thumbnail.py`:
```python
import os
import subprocess
import shutil

class ThumbnailService:
    def __init__(self, storage_dir: str = None):
        if storage_dir is None:
            storage_dir = os.path.expanduser("~/.seedance-client")
        self.storage_dir = storage_dir
        self.thumbnail_dir = os.path.join(storage_dir, "thumbnails")
        os.makedirs(self.thumbnail_dir, exist_ok=True)

    def extract_thumbnail(self, video_path: str, task_id: str) -> str:
        """Extract first frame as thumbnail."""
        if not shutil.which("ffmpeg"):
            return None

        thumbnail_path = os.path.join(self.thumbnail_dir, f"{task_id}.jpg")
        cmd = ['ffmpeg', '-y', '-i', video_path, '-ss', '00:00:01', '-vframes', '1', '-q:v', '2', thumbnail_path]

        try:
            subprocess.run(cmd, check=True, capture_output=True)
            return thumbnail_path
        except subprocess.CalledProcessError:
            return None
```

- [ ] **Step 6: Commit**

```bash
git add backend/services/downloader.py backend/services/concat.py backend/utils/cleanup.py backend/utils/thumbnail.py tests/backend/conftest.py
git commit -m "feat: implement backend services"
```

---

## Phase 2: Frontend Integration

### Task 6: Setup Tauri Project

**Files:**
- Create: `src-tauri/` directory structure
- Create: `src-tauri/tauri.conf.json`
- Create: `src-tauri/Cargo.toml`
- Create: `src-tauri/src/main.rs`

- [ ] **Step 1: Initialize Tauri project**

```bash
# First ensure frontend is ready
npm install

# Initialize Tauri (this creates src-tauri directory)
npm create tauri-app@latest -- --template vanilla
# Or manually create if command fails
```

- [ ] **Step 2: Configure Tauri**

`src-tauri/tauri.conf.json`:
```json
{
  "$schema": "https://schema.tauri.app/config/2",
  "productName": "Seedance Client",
  "version": "1.0.0",
  "identifier": "com.seedance.client",
  "build": {
    "frontendDist": "../dist",
    "devUrl": "http://localhost:3000",
    "beforeBuildCommand": "npm run build",
    "beforeDevCommand": "npm run dev"
  },
  "app": {
    "withGlobalTauri": true,
    "windows": [
      {
        "title": "Seedance Client",
        "width": 1400,
        "height": 900,
        "resizable": true,
        "fullscreen": false
      }
    ]
  },
  "bundle": {
    "active": true,
    "targets": "all",
    "icon": [
      "icons/32x32.png",
      "icons/128x128.png",
      "icons/icon.icns",
      "icons/icon.ico"
    ]
  },
  "plugins": {
    "shell": {
      "sidecar": [
        {
          "name": "seedance-backend",
          "path": "binaries/seedance-backend-{target}"
        }
      ],
      "scope": [
        {
          "name": "ffmpeg",
          "cmd": "ffmpeg",
          "args": true
        }
      ]
    }
  }
}
```

- [ ] **Step 3: Create Cargo.toml**

`src-tauri/Cargo.toml`:
```toml
[package]
name = "seedance-client"
version = "1.0.0"
edition = "2021"

[build-dependencies]
tauri-build = { version = "2", features = [] }

[dependencies]
tauri = { version = "2", features = ["shell-sidecar"] }
tauri-plugin-shell = "2"
serde = { version = "1", features = ["derive"] }
serde_json = "1"

[features]
default = ["custom-protocol"]
custom-protocol = ["tauri/custom-protocol"]
```

- [ ] **Step 4: Create main.rs with sidecar spawn**

`src-tauri/src/main.rs`:
```rust
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::Manager;
use tauri_plugin_shell::ShellExt;

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .setup(|app| {
            // Spawn Python sidecar
            let shell = app.shell();
            let sidecar_command = shell.sidecar("seedance-backend").unwrap();

            let (mut _rx, child) = sidecar_command.spawn().expect("Failed to spawn sidecar");

            // Store child handle for later cleanup
            app.manage(child);

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

- [ ] **Step 5: Commit**

```bash
git add src-tauri/
git commit -m "feat: setup Tauri project with sidecar configuration"
```

---

### Task 7: Create Frontend API Client

**Files:**
- Create: `src/lib/api.ts`
- Create: `src/lib/modeMapping.ts`
- Create: `src/hooks/useApi.ts`

- [ ] **Step 1: Create mode mapping**

`src/lib/modeMapping.ts`:
```typescript
// Frontend mode names (what UI displays) -> Backend mode names
export const MODE_MAPPING: Record<string, string> = {
  'text-to-video': 'text2video',
  'all-around': 'all_ref',
  'image-to-video': 'image2video_first',
  'first-last-frame': 'image2video_first_last',
  'image-reference': 'image2video_ref',
};

export const BACKEND_TO_FRONTEND: Record<string, string> = {
  'text2video': 'text-to-video',
  'all_ref': 'all-around',
  'image2video_first': 'image-to-video',
  'image2video_first_last': 'first-last-frame',
  'image2video_ref': 'image-reference',
};

export function toBackendMode(frontendMode: string): string {
  return MODE_MAPPING[frontendMode] || frontendMode;
}

export function toFrontendMode(backendMode: string): string {
  return BACKEND_TO_FRONTEND[backendMode] || backendMode;
}
```

- [ ] **Step 2: Create API client**

`src/lib/api.ts`:
```typescript
const API_BASE = 'http://localhost:8000/api';

export interface GenerateRequest {
  mode: string;
  prompt: string;
  image_urls?: string[];
  video_urls?: string[];
  audio_urls?: string[];
  ratio: string;
  resolution: string;
  duration: number;
  duration_mode: 'seconds' | 'smart';
  frames?: number;
  seed: number;
  generate_audio: boolean;
  camera_fixed: boolean;
  watermark: boolean;
  count: number;
}

export interface Task {
  id: string;
  status: 'pending' | 'processing' | 'succeeded' | 'failed' | 'cancelled';
  status_detail?: string;
  prompt: string;
  mode: string;
  settings: Record<string, any>;
  video_url?: string;
  local_path?: string;
  thumbnail_path?: string;
  created_at: string;
  completed_at?: string;
  error?: string;
}

export interface Settings {
  output_directory: string;
  api_key: string;
  model_endpoint_id: string;
  default_model: string;
  default_ratio: string;
  default_resolution: string;
  default_duration_mode: string;
  default_duration: number;
  default_generate_audio: boolean;
  language: string;
}

class ApiClient {
  async generate(req: GenerateRequest): Promise<{ task_ids: string[] }> {
    const res = await fetch(`${API_BASE}/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    });
    if (!res.ok) throw new Error(`Generate failed: ${res.statusText}`);
    return res.json();
  }

  async getTask(taskId: string): Promise<Task> {
    const res = await fetch(`${API_BASE}/task/${taskId}`);
    if (!res.ok) throw new Error(`Get task failed: ${res.statusText}`);
    return res.json();
  }

  async getTasks(): Promise<Task[]> {
    const res = await fetch(`${API_BASE}/tasks`);
    if (!res.ok) throw new Error(`Get tasks failed: ${res.statusText}`);
    return res.json();
  }

  async deleteTask(taskId: string): Promise<void> {
    const res = await fetch(`${API_BASE}/task/${taskId}`, { method: 'DELETE' });
    if (!res.ok) throw new Error(`Delete task failed: ${res.statusText}`);
  }

  async cancelTask(taskId: string): Promise<void> {
    const res = await fetch(`${API_BASE}/task/${taskId}/cancel`, { method: 'POST' });
    if (!res.ok) throw new Error(`Cancel task failed: ${res.statusText}`);
  }

  async getSettings(): Promise<Settings> {
    const res = await fetch(`${API_BASE}/settings`);
    if (!res.ok) throw new Error(`Get settings failed: ${res.statusText}`);
    return res.json();
  }

  async updateSettings(settings: Partial<Settings>): Promise<void> {
    const res = await fetch(`${API_BASE}/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
    });
    if (!res.ok) throw new Error(`Update settings failed: ${res.statusText}`);
  }

  async validateApiKey(apiKey: string, endpointId: string): Promise<{ valid: boolean; error?: string }> {
    const res = await fetch(`${API_BASE}/settings/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: apiKey, model_endpoint_id: endpointId }),
    });
    return res.json();
  }

  async checkFfmpeg(): Promise<{ installed: boolean }> {
    const res = await fetch(`${API_BASE}/ffmpeg/check`);
    return res.json();
  }

  getVideoUrl(taskId: string): string {
    return `${API_BASE}/video/${taskId}`;
  }
}

export const api = new ApiClient();
```

- [ ] **Step 3: Create useApi hook**

`src/hooks/useApi.ts`:
```typescript
import { useState, useCallback } from 'react';
import { api, GenerateRequest, Task, Settings } from '@/lib/api';

export function useApi() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generate = useCallback(async (req: GenerateRequest) => {
    setLoading(true);
    setError(null);
    try {
      const result = await api.generate(req);
      return result;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error');
      throw e;
    } finally {
      setLoading(false);
  }, []);

  const getTask = useCallback(async (taskId: string) => {
    return api.getTask(taskId);
  }, []);

  const pollTask = useCallback(async (taskId: string, interval: number = 3000) => {
    while (true) {
      const task = await api.getTask(taskId);
      if (task.status !== 'pending' && task.status !== 'processing') {
        return task;
      }
      await new Promise(resolve => setTimeout(resolve, interval));
    }
  }, []);

  return { loading, error, generate, getTask, pollTask };
}

export function useTasks() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchTasks = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getTasks();
      setTasks(data);
    } finally {
      setLoading(false);
    }
  }, []);

  const deleteTask = useCallback(async (taskId: string) => {
    await api.deleteTask(taskId);
    // Use functional update to avoid stale closure
    setTasks(prevTasks => prevTasks.filter(t => t.id !== taskId));
  }, []);

  return { tasks, loading, fetchTasks, deleteTask };
}

export function useSettings() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchSettings = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getSettings();
      setSettings(data);
    } finally {
      setLoading(false);
    }
  }, []);

  const updateSettings = useCallback(async (updates: Partial<Settings>) => {
    await api.updateSettings(updates);
    setSettings(prev => prev ? { ...prev, ...updates } : null);
  }, []);

  return { settings, loading, fetchSettings, updateSettings };
}
```

- [ ] **Step 4: Commit**

```bash
git add src/lib/api.ts src/lib/modeMapping.ts src/hooks/useApi.ts
git commit -m "feat: create frontend API client and hooks"
```

---

### Task 8: Integrate Existing Frontend

**Files:**
- Modify: `src/App.tsx` (replace Gemini API with local API)
- Modify: `src/main.tsx` (remove Gemini imports)
- Modify: `vite.config.ts` (remove Gemini config)

- [ ] **Step 1: Update vite.config.ts**

Remove Gemini API key definition:
```typescript
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
  server: {
    port: 3000,
    host: '0.0.0.0',
  },
});
```

- [ ] **Step 2: Update main.tsx**

`src/main.tsx`:
```typescript
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
```

- [ ] **Step 3: Update App.tsx - Replace mock data with API**

See detailed changes in next task (Task 9) for full App integration.

- [ ] **Step 4: Remove Gemini dependencies from package.json**

```bash
npm uninstall @google/genai dotenv
```

- [ ] **Step 5: Test frontend starts**

```bash
npm run dev
# Expected: Frontend running on localhost:3000
# Should show UI (API calls will fail until backend is running)
```

- [ ] **Step 6: Commit**

```bash
git add vite.config.ts src/main.tsx package.json package-lock.json
git commit -m "feat: remove Gemini API, prepare for local API integration"
```

---

### Task 9: Implement Settings Panel

**Files:**
- Create: `src/components/SettingsPanel.tsx`
- Modify: `src/App.tsx` (add settings panel to header)

- [ ] **Step 1: Create SettingsPanel component**

`src/components/SettingsPanel.tsx`:
```typescript
import React, { useState, useEffect } from 'react';
import { Settings, FolderOpen, Check, X, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { useSettings } from '@/hooks/useApi';
import { api } from '@/lib/api';

export function SettingsPanel() {
  const { settings, fetchSettings, updateSettings } = useSettings();
  const [outputDir, setOutputDir] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [endpointId, setEndpointId] = useState('');
  const [ffmpegStatus, setFfmpegStatus] = useState(false);
  const [validating, setValidating] = useState(false);
  const [validResult, setValidResult] = useState<{ valid: boolean; error?: string } | null>(null);

  useEffect(() => {
    fetchSettings();
    api.checkFfmpeg().then(res => setFfmpegStatus(res.installed));
  }, [fetchSettings]);

  useEffect(() => {
    if (settings) {
      setOutputDir(settings.output_directory);
      setApiKey(settings.api_key);
      setEndpointId(settings.model_endpoint_id);
    }
  }, [settings]);

  const handleValidateApiKey = async () => {
    setValidating(true);
    setValidResult(null);
    try {
      const result = await api.validateApiKey(apiKey, endpointId);
      setValidResult(result);
    } catch (e) {
      setValidResult({ valid: false, error: 'Validation failed' });
    } finally {
      setValidating(false);
    }
  };

  const handleSave = async () => {
    await updateSettings({
      output_directory: outputDir,
      api_key: apiKey,
      model_endpoint_id: endpointId,
    });
  };

  // In Tauri, we can use the dialog API for folder selection
  const handleSelectFolder = async () => {
    // @ts-ignore - Tauri API
    if (window.__TAURI__) {
      // @ts-ignore
      const folder = await window.__TAURI__.dialog.open({ directory: true });
      if (folder) setOutputDir(folder);
    }
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="text-white/60 hover:text-white">
          <Settings className="w-5 h-5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 bg-[#1a1c21] border-white/10 text-white p-4" align="end">
        <div className="space-y-4">
          <h3 className="text-sm font-semibold">设置</h3>
          <Separator className="bg-white/10" />

          {/* Output Directory */}
          <div className="space-y-2">
            <Label className="text-xs text-white/40">输出目录</Label>
            <div className="flex gap-2">
              <input
                value={outputDir}
                onChange={(e) => setOutputDir(e.target.value)}
                className="flex-1 bg-white/5 border border-white/10 rounded px-2 py-1 text-sm"
              />
              <Button variant="ghost" size="icon" onClick={handleSelectFolder}>
                <FolderOpen className="w-4 h-4" />
              </Button>
            </div>
          </div>

          {/* API Key */}
          <div className="space-y-2">
            <Label className="text-xs text-white/40">API Key</Label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className="w-full bg-white/5 border border-white/10 rounded px-2 py-1 text-sm"
              placeholder="ARK_API_KEY"
            />
          </div>

          {/* Model Endpoint ID */}
          <div className="space-y-2">
            <Label className="text-xs text-white/40">接入点 ID</Label>
            <input
              value={endpointId}
              onChange={(e) => setEndpointId(e.target.value)}
              className="w-full bg-white/5 border border-white/10 rounded px-2 py-1 text-sm"
              placeholder="ep-xxxxx"
            />
          </div>

          {/* Validate Button */}
          <Button
            variant="outline"
            size="sm"
            onClick={handleValidateApiKey}
            disabled={validating || !apiKey}
            className="w-full"
          >
            {validating ? '验证中...' : '验证配置'}
            {validResult && (
              validResult.valid
                ? <Check className="w-4 h-4 ml-2 text-green-500" />
                : <X className="w-4 h-4 ml-2 text-red-500" />
            )}
          </Button>
          {validResult?.error && (
            <p className="text-xs text-red-400">{validResult.error}</p>
          )}

          {/* FFmpeg Status */}
          <div className="flex items-center gap-2 text-xs">
            <span className="text-white/40">FFmpeg:</span>
            {ffmpegStatus
              ? <span className="text-green-400 flex items-center gap-1"><Check className="w-3 h-3" />已安装</span>
              : <span className="text-red-400 flex items-center gap-1"><AlertCircle className="w-3 h-3" />未安装</span>
            }
          </div>

          <Separator className="bg-white/10" />
          <Button onClick={handleSave} className="w-full bg-white text-black">
            保存设置
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
```

- [ ] **Step 2: Add SettingsPanel to App.tsx header**

In `src/App.tsx`, modify the header section:
```tsx
import { SettingsPanel } from '@/components/SettingsPanel';

// In the header JSX, add:
<header className="h-16 flex items-center justify-between px-6 border-b border-white/5">
  <div className="flex items-center gap-3">
    <span className="text-lg font-semibold tracking-tight">工作台</span>
  </div>
  <SettingsPanel />
</header>
```

- [ ] **Step 3: Test settings panel rendering**

```bash
npm run dev
# Expected: Settings icon visible in header
# Click opens popover with settings fields
```

- [ ] **Step 4: Commit**

```bash
git add src/components/SettingsPanel.tsx src/App.tsx
git commit -m "feat: implement settings panel with output directory and API config"
```

---

### Task 10: Implement Video Preview Component

**Files:**
- Create: `src/components/VideoPreview.tsx`
- Modify: `src/App.tsx` (replace static video area)

- [ ] **Step 1: Create VideoPreview component**

`src/components/VideoPreview.tsx`:
```typescript
import React, { useState, useRef, useEffect } from 'react';
import { Play, Pause, Volume2, VolumeX, Maximize2, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { Task } from '@/lib/api';

interface VideoPreviewProps {
  task?: Task;
  videoUrl?: string;
}

export function VideoPreview({ task, videoUrl }: VideoPreviewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const src = videoUrl || (task?.video_url) || null;

  useEffect(() => {
    if (!src) {
      setPlaying(false);
      setCurrentTime(0);
      setDuration(0);
    }
  }, [src]);

  const handlePlayPause = () => {
    if (!videoRef.current) return;
    if (playing) {
      videoRef.current.pause();
    } else {
      videoRef.current.play();
    }
    setPlaying(!playing);
  };

  const handleTimeUpdate = () => {
    if (!videoRef.current) return;
    setCurrentTime(videoRef.current.currentTime);
  };

  const handleLoadedMetadata = () => {
    if (!videoRef.current) return;
    setDuration(videoRef.current.duration);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!videoRef.current) return;
    const time = parseFloat(e.target.value);
    videoRef.current.currentTime = time;
    setCurrentTime(time);
  };

  const handleFullscreen = () => {
    if (!videoRef.current) return;
    videoRef.current.requestFullscreen();
  };

  const handleDownload = () => {
    if (!src) return;
    const a = document.createElement('a');
    a.href = src;
    a.download = `video-${task?.id || 'download'}.mp4`;
    a.click();
  };

  const formatTime = (time: number) => {
    const mins = Math.floor(time / 60);
    const secs = Math.floor(time % 60);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <Card className="w-full h-full max-h-[750px] aspect-video bg-[#1a1c21] border-white/10 flex items-center justify-center relative group overflow-hidden shadow-2xl">
      {src ? (
        <>
          <video
            ref={videoRef}
            src={src}
            className="w-full h-full object-contain"
            onTimeUpdate={handleTimeUpdate}
            onLoadedMetadata={handleLoadedMetadata}
            onEnded={() => setPlaying(false)}
          />

          {/* Controls overlay */}
          <div className="absolute bottom-6 left-6 right-6 flex items-center justify-between opacity-0 group-hover:opacity-100 transition-opacity">
            <div className="flex items-center gap-4">
              <Button size="icon" variant="ghost" onClick={handlePlayPause} className="text-white/60 hover:text-white">
                {playing ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
              </Button>
              <input
                type="range"
                min={0}
                max={duration || 100}
                value={currentTime}
                onChange={handleSeek}
                className="w-48 h-1 bg-white/10 rounded-full appearance-none cursor-pointer"
              />
              <span className="text-[10px] font-mono text-white/60">
                {formatTime(currentTime)} / {formatTime(duration)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button size="icon" variant="ghost" onClick={() => setMuted(!muted)} className="text-white/60 hover:text-white">
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </Button>
              <Button size="icon" variant="ghost" onClick={handleFullscreen} className="text-white/60 hover:text-white">
                <Maximize2 className="w-4 h-4" />
              </Button>
              <Button size="icon" variant="ghost" onClick={handleDownload} className="text-white/60 hover:text-white">
                <Download className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </>
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-purple-500/5 flex items-center justify-center">
          <div className="w-20 h-20 rounded-full bg-white/5 border border-white/10 flex items-center justify-center backdrop-blur-sm">
            <Play className="w-8 h-8 fill-white/20 text-white/20" />
          </div>
        </div>
      )}
    </Card>
  );
}
```

- [ ] **Step 2: Integrate VideoPreview in App.tsx**

Replace the static video card with:
```tsx
import { VideoPreview } from '@/components/VideoPreview';

// Add state for selected task
const [selectedTask, setSelectedTask] = useState<Task | null>(null);

// Replace video area JSX
<div className="flex-1 p-8 flex flex-col items-center justify-center overflow-hidden">
  <div className="w-full max-w-6xl h-full flex items-center justify-center">
    <VideoPreview task={selectedTask} />
  </div>
</div>
```

- [ ] **Step 3: Commit**

```bash
git add src/components/VideoPreview.tsx src/App.tsx
git commit -m "feat: implement video preview with playback controls"
```

---

### Task 11: Implement History Task List

**Files:**
- Create: `src/components/HistoryList.tsx`
- Create: `src/components/TaskItem.tsx`
- Modify: `src/App.tsx`

- [ ] **Step 1: Create TaskItem component**

`src/components/TaskItem.tsx`:
```typescript
import React from 'react';
import { Play, Trash2, RefreshCw, Check, X, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { Task } from '@/lib/api';
import { toFrontendMode } from '@/lib/modeMapping';

interface TaskItemProps {
  task: Task;
  onSelect: (task: Task) => void;
  onDelete: (taskId: string) => void;
  onRetry: (task: Task) => void;
}

export function TaskItem({ task, onSelect, onDelete, onRetry }: TaskItemProps) {
  const statusColors = {
    pending: 'bg-yellow-500/20 text-yellow-400',
    processing: 'bg-blue-500/20 text-blue-400',
    succeeded: 'bg-green-500/20 text-green-400',
    failed: 'bg-red-500/20 text-red-400',
    cancelled: 'bg-gray-500/20 text-gray-400',
  };

  const statusIcons = {
    pending: <Clock className="w-3 h-3" />,
    processing: <RefreshCw className="w-3 h-3 animate-spin" />,
    succeeded: <Check className="w-3 h-3" />,
    failed: <X className="w-3 h-3" />,
    cancelled: <X className="w-3 h-3" />,
  };

  const title = task.prompt.slice(0, 20) + (task.prompt.length > 20 ? '...' : '');

  return (
    <div
      className="group px-4 py-3 rounded-lg hover:bg-white/5 transition-all cursor-pointer flex items-center justify-between"
      onClick={() => onSelect(task)}
    >
      <div className="flex flex-col min-w-0 gap-1">
        <h4 className="text-sm font-medium truncate group-hover:text-white transition-colors">
          {title}
        </h4>
        <div className="flex items-center gap-2">
          <Badge className={cn('text-[10px]', statusColors[task.status])}>
            {statusIcons[task.status]}
            <span className="ml-1">{task.status}</span>
          </Badge>
          <span className="text-[10px] text-white/40">{toFrontendMode(task.mode)}</span>
        </div>
      </div>
      <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
        {task.status === 'succeeded' && (
          <Play className="w-3 h-3 text-white/60" />
        )}
        {task.status === 'failed' && (
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            onClick={(e) => { e.stopPropagation(); onRetry(task); }}
          >
            <RefreshCw className="w-3 h-3" />
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6"
          onClick={(e) => { e.stopPropagation(); onDelete(task.id); }}
        >
          <Trash2 className="w-3 h-3 text-red-400" />
        </Button>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Create HistoryList component**

`src/components/HistoryList.tsx`:
```typescript
import React, { useEffect } from 'react';
import { Plus, List } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { TaskItem } from '@/components/TaskItem';
import { useTasks } from '@/hooks/useApi';
import { Task } from '@/lib/api';

interface HistoryListProps {
  onSelectTask: (task: Task) => void;
  onRetryTask: (task: Task) => void;
}

export function HistoryList({ onSelectTask, onRetryTask }: HistoryListProps) {
  const { tasks, loading, fetchTasks, deleteTask } = useTasks();

  useEffect(() => {
    fetchTasks();
    // Poll for updates every 30 seconds
    const interval = setInterval(fetchTasks, 30000);
    return () => clearInterval(interval);
  }, [fetchTasks]);

  return (
    <aside className="w-[20%] border-r border-white/5 bg-[#14161b] flex flex-col z-10">
      <div className="p-6 border-b border-white/5">
        <Button className="w-full bg-white text-[#0f1115] hover:bg-white/90 gap-2 h-11 font-semibold">
          <Plus className="w-4 h-4" />
          <span>新建任务</span>
        </Button>
      </div>

      <div className="flex-1 overflow-hidden flex flex-col">
        <div className="px-6 py-4 flex items-center justify-between">
          <span className="text-sm font-medium text-white/60">历史任务</span>
          <Button
            variant="ghost"
            size="sm"
            className="text-xs text-white/40 hover:text-white"
            onClick={fetchTasks}
          >
            {loading ? '刷新中...' : '刷新'}
          </Button>
        </div>

        <ScrollArea className="flex-1">
          <div className="px-2 space-y-1 pb-6">
            {tasks.length === 0 ? (
              <div className="px-4 py-8 text-center text-white/40 text-xs">
                <List className="w-8 h-8 mx-auto mb-2 opacity-40" />
                暂无任务记录
              </div>
            ) : (
              tasks.map((task) => (
                <TaskItem
                  key={task.id}
                  task={task}
                  onSelect={onSelectTask}
                  onDelete={deleteTask}
                  onRetry={onRetryTask}
                />
              ))
            )}
          </div>
        </ScrollArea>
      </div>
    </aside>
  );
}
```

- [ ] **Step 3: Integrate HistoryList in App.tsx**

```tsx
import { HistoryList } from '@/components/HistoryList';

// Replace sidebar JSX with:
<HistoryList
  onSelectTask={(task) => setSelectedTask(task)}
  onRetryTask={(task) => {
    // Implement retry logic - resubmit with same params
    const req = {
      mode: task.mode,
      prompt: task.prompt,
      ...task.settings,
    };
    generate(req);
  }}
/>
```

- [ ] **Step 4: Commit**

```bash
git add src/components/HistoryList.tsx src/components/TaskItem.tsx src/App.tsx
git commit -m "feat: implement history task list with status badges"
```

---

## Phase 3: Sidecar Configuration

### Task 12: Build Python Backend with PyInstaller

**Files:**
- Create: `backend/build.spec`
- Modify: `backend/requirements.txt` (add pyinstaller)

- [ ] **Step 1: Add PyInstaller to requirements**

```txt
pyinstaller==6.10.0
```

- [ ] **Step 2: Create PyInstaller spec file**

`backend/build.spec`:
```python
# -*- mode: python ; coding: utf-8 -*-
import sys
import os

block_cipher = None

a = Analysis(
    ['main.py'],
    pathex=['backend'],
    binaries=[],
    datas=[],
    hiddenimports=[
        'uvicorn.logging',
        'uvicorn.loops',
        'uvicorn.loops.auto',
        'uvicorn.protocols',
        'uvicorn.protocols.http',
        'uvicorn.protocols.http.auto',
        'uvicorn.protocols.websockets',
        'uvicorn.protocols.websockets.auto',
        'uvicorn.lifespan',
        'uvicorn.lifespan.on',
    ],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    win_no_prefer_redirects=False,
    win_private_assemblies=False,
    cipher=block_cipher,
    noarchive=False,
)

pyz = PYZ(a.pure, a.zipped_data, cipher=block_cipher)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.zipfiles,
    a.datas,
    [],
    name='seedance-backend',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=True,  # Keep console for debugging
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)
```

- [ ] **Step 3: Build executable**

```bash
cd backend
pip install pyinstaller
pyinstaller build.spec --onefile
# Output: backend/dist/seedance-backend
```

- [ ] **Step 4: Copy to Tauri binaries**

```bash
mkdir -p src-tauri/binaries
cp backend/dist/seedance-backend src-tauri/binaries/

# For macOS, name with -darwin suffix
mv src-tauri/binaries/seedance-backend src-tauri/binaries/seedance-backend-darwin
```

- [ ] **Step 5: Test sidecar runs**

```bash
./src-tauri/binaries/seedance-backend-darwin --port 8000 &
curl http://localhost:8000/api/health
# Expected: {"status": "ok"}
```

- [ ] **Step 6: Commit**

```bash
git add backend/build.spec backend/requirements.txt src-tauri/binaries/
git commit -m "feat: configure PyInstaller build for sidecar"
```

---

### Task 13: Implement Sidecar Port Discovery

**Files:**
- Modify: `backend/main.py` (add port argument)
- Modify: `src-tauri/src/main.rs` (dynamic port)
- Create: `src/hooks/useBackend.ts`

- [ ] **Step 1: Add port argument to backend**

`backend/main.py` add at top:
```python
import argparse

parser = argparse.ArgumentParser()
parser.add_argument('--port', type=int, default=8000)
args = parser.parse_args()

# Replace uvicorn run with:
if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=args.port)
```

- [ ] **Step 2: Implement dynamic port in Rust**

`src-tauri/src/main.rs`:
```rust
use std::sync::atomic::{AtomicU16, Ordering};
use tauri::Manager;
use tauri_plugin_shell::ShellExt;

static PORT: AtomicU16 = AtomicU16::new(8000);

fn find_available_port() -> u16 {
    // Try ports 8000-8999
    for port in 8000..9000 {
        if let Ok(_) = std::net::TcpListener::bind(("127.0.0.1", port)) {
            return port;
        }
    }
    8000 // Fallback
}

fn main() {
    let port = find_available_port();
    PORT.store(port, Ordering::SeqCst);

    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .setup(|app| {
            let shell = app.shell();

            // Spawn sidecar with port argument
            let sidecar_command = shell
                .sidecar("seedance-backend")
                .unwrap()
                .args(["--port", &port.to_string()]);

            let (_rx, child) = sidecar_command.spawn().expect("Failed to spawn sidecar");
            app.manage(child);

            // Emit port to frontend
            app.emit("backend-port", port).ok();

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

- [ ] **Step 3: Create useBackend hook**

`src/hooks/useBackend.ts`:
```typescript
import { useState, useEffect } from 'react';

export function useBackend() {
  const [port, setPort] = useState<number | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Listen for Tauri event
    // @ts-ignore
    if (window.__TAURI__) {
      // @ts-ignore
      window.__TAURI__.event.listen('backend-port', (event: any) => {
        setPort(event.payload);
        // Update API base URL
        const apiBase = `http://localhost:${event.payload}/api`;
        // Store in global or context
        localStorage.setItem('apiBase', apiBase);
        setReady(true);
      });
    } else {
      // Development mode - assume port 8000
      setPort(8000);
      setReady(true);
    }
  }, []);

  return { port, ready };
}
```

- [ ] **Step 4: Update API client to use dynamic port**

`src/lib/api.ts`:
```typescript
function getApiBase(): string {
  return localStorage.getItem('apiBase') || 'http://localhost:8000/api';
}

class ApiClient {
  private getBase() {
    return getApiBase();
  }

  async generate(req: GenerateRequest): Promise<{ task_ids: string[] }> {
    const res = await fetch(`${this.getBase()}/generate`, {
      // ... rest same
    });
    // ...
  }
  // ... update all methods to use this.getBase()
}
```

- [ ] **Step 5: Commit**

```bash
git add backend/main.py src-tauri/src/main.rs src/hooks/useBackend.ts src/lib/api.ts
git commit -m "feat: implement dynamic port allocation for sidecar"
```

---

## Phase 4: Polish & Testing

### Task 14: End-to-End Testing

**Files:**
- Modify: `src/App.tsx` (final integration)

- [ ] **Step 1: Verify full workflow**

```bash
# Start backend
cd backend && python main.py --port 8000

# Start frontend
npm run dev

# Test:
# 1. Settings panel opens and saves
# 2. Generate button submits task
# 3. Task appears in history list
# 4. Task status updates (polling)
# 5. Video preview works when task succeeds
# 6. Download button works
```

- [ ] **Step 2: Test error handling**

```bash
# Test with invalid API key
# Expected: Validation shows error

# Test FFmpeg check
# Expected: Shows installed/not installed status
```

- [ ] **Step 3: Manual QA checklist**

- [ ] Settings panel UI correct
- [ ] History list updates on new task
- [ ] Video playback controls work
- [ ] Delete task removes from list
- [ ] Cancel task updates status

- [ ] **Step 4: Commit**

```bash
git add .
git commit -m "test: end-to-end testing and bug fixes"
```

---

### Task 15: Build Release Version

- [ ] **Step 1: Build frontend**

```bash
npm run build
# Output: dist/
```

- [ ] **Step 2: Build Python sidecar**

```bash
cd backend && pyinstaller build.spec --onefile
cp dist/seedance-backend ../src-tauri/binaries/seedance-backend-darwin
```

- [ ] **Step 3: Build Tauri app**

```bash
cargo tauri build
# Output: src-tauri/target/release/bundle/
# - macOS: .dmg and .app
```

- [ ] **Step 4: Test release build**

```bash
# Open the built app
open src-tauri/target/release/bundle/macos/Seedance Client.app

# Verify:
# - App launches
# - Sidecar starts
# - UI renders
# - API calls work
```

- [ ] **Step 5: Commit release**

```bash
git tag v1.0.0
git commit --allow-empty -m "release: v1.0.0 desktop client"
```

---

## Summary

This plan covers:
- **Phase 1**: Backend FastAPI service with storage, generation, and API routes
- **Phase 2**: Frontend integration with settings panel, video preview, history list
- **Phase 3**: Tauri sidecar configuration with dynamic port
- **Phase 4**: Testing and release build

**Additional Components Added:**
- Backend services: downloader, concat, cleanup, thumbnail
- pytest conftest.py for test infrastructure
- ControlPanel component for generation form
- Tauri lib.rs with dialog commands
- Archive support in storage service
- Continuous generation, video stream, thumbnail endpoints

Each task follows TDD approach with specific file paths, complete code, and verification steps.

---

## Appendix: Quick Start Commands

```bash
# Start backend development server
cd backend && uvicorn main:app --reload --port 8000

# Start frontend development server
npm run dev

# Run backend tests
cd backend && pytest tests/ -v

# Build Python sidecar
cd backend && pyinstaller build.spec --onefile

# Build Tauri app
cargo tauri build
```