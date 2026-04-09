import uuid
import os
import asyncio
import shutil
from datetime import datetime, timezone, timedelta
from typing import List
from fastapi import APIRouter, HTTPException, Depends, BackgroundTasks
from fastapi.responses import FileResponse
from api.models import (
    GenerateRequest, SettingsModel,
    ValidateApiKeyRequest, ValidateApiKeyResponse,
    ContinuousGenerateRequest, TaskStatus
)
from api.dependencies import get_storage, get_generator
from services.storage import StorageService
from services.generator import GeneratorService

router = APIRouter()

def get_local_now():
    """Get current local time with timezone info."""
    return datetime.now().astimezone()

@router.get("/settings")
async def get_settings(storage: StorageService = Depends(get_storage)):
    return storage.load_settings()

@router.put("/settings")
async def update_settings(
    settings: SettingsModel,
    storage: StorageService = Depends(get_storage)
):
    storage.save_settings(settings.model_dump())
    return storage.load_settings()

@router.post("/settings/validate")
async def validate_api_key(
    req: ValidateApiKeyRequest,
):
    try:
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
):
    batch_id = str(uuid.uuid4())  # Create batch ID for grouping
    task_id = str(uuid.uuid4())

    # Create task record
    task = {
        "id": task_id,
        "batch_id": batch_id,
        "status": TaskStatus.PENDING.value,
        "prompt": req.prompt,
        "mode": req.mode.value,
        "settings": req.model_dump(exclude={"prompt", "mode"}),
        "created_at": get_local_now().isoformat(),
    }
    storage.add_task(task)

    # Handle batch generation (count > 1)
    task_ids = [task_id]
    if req.count > 1:
        for i in range(1, req.count):
            batch_task_id = str(uuid.uuid4())
            batch_task = task.copy()
            batch_task["id"] = batch_task_id
            batch_task["settings"]["seed"] = req.seed + i  # Different seed
            storage.add_task(batch_task)
            task_ids.append(batch_task_id)

    # Start background generation for each task
    generator = get_generator(storage)
    for tid in task_ids:
        background_tasks.add_task(
            process_generation_task,
            tid, req, storage, generator
        )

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
                    "completed_at": get_local_now().isoformat(),
                })
                break
            elif result["status"] in ["failed", "cancelled"]:
                storage.update_task(task_id, {
                    "status": TaskStatus.FAILED.value,
                    "error": result["error"],
                    "completed_at": get_local_now().isoformat(),
                })
                break

            await asyncio.sleep(10)  # Poll every 10 seconds

    except Exception as e:
        storage.update_task(task_id, {
            "status": TaskStatus.FAILED.value,
            "error": str(e),
            "completed_at": get_local_now().isoformat(),
        })

@router.get("/tasks")
async def list_tasks(storage: StorageService = Depends(get_storage)):
    data = storage.load_tasks()
    return data["tasks"]

@router.get("/tasks/{task_id}")
async def get_task(
    task_id: str,
    storage: StorageService = Depends(get_storage)
):
    task = storage.get_task(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    return task

@router.delete("/tasks/{task_id}")
async def delete_task(
    task_id: str,
    storage: StorageService = Depends(get_storage)
):
    storage.delete_task(task_id)
    return {"success": True}

@router.post("/tasks/{task_id}/cancel")
async def cancel_task(
    task_id: str,
    storage: StorageService = Depends(get_storage)
):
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
):
    """Submit continuous multi-shot generation tasks."""
    task_ids = []
    last_frame_url = req.initial_image_url
    generator = get_generator(storage)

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
            "created_at": get_local_now().isoformat(),
        }
        storage.add_task(task)
        task_ids.append(task_id)

        # Start background generation
        background_tasks.add_task(
            process_continuous_task,
            task_id, prompt, image_urls, req, storage, generator
        )

    return {"task_ids": task_ids}

async def process_continuous_task(
    task_id: str,
    prompt: str,
    image_urls: List[str],
    req: ContinuousGenerateRequest,
    storage: StorageService,
    generator: GeneratorService,
):
    """Process continuous generation task."""
    try:
        storage.update_task(task_id, {"status": TaskStatus.PROCESSING.value})

        api_task_id = await generator.submit_task(
            frontend_mode="image2video_first",
            prompt=prompt,
            image_urls=image_urls,
            video_urls=[],
            audio_urls=[],
            ratio=req.ratio.value,
            resolution=req.resolution.value,
            duration=req.duration,
            frames=None,
            seed=11,
            generate_audio=req.generate_audio,
            camera_fixed=req.camera_fixed,
            watermark=req.watermark,
        )

        while True:
            result = await generator.poll_task(api_task_id)
            storage.update_task(task_id, {"status_detail": result["status"]})

            if result["status"] == "succeeded":
                storage.update_task(task_id, {
                    "status": TaskStatus.SUCCEEDED.value,
                    "video_url": result["video_url"],
                    "completed_at": get_local_now().isoformat(),
                })
                break
            elif result["status"] in ["failed", "cancelled"]:
                storage.update_task(task_id, {
                    "status": TaskStatus.FAILED.value,
                    "error": result["error"],
                    "completed_at": get_local_now().isoformat(),
                })
                break

            await asyncio.sleep(10)

    except Exception as e:
        storage.update_task(task_id, {
            "status": TaskStatus.FAILED.value,
            "error": str(e),
            "completed_at": get_local_now().isoformat(),
        })

@router.get("/video/{task_id}")
async def get_video(task_id: str, storage: StorageService = Depends(get_storage)):
    """Stream video file for preview/download."""
    task = storage.get_task(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    local_path = task.get("local_path")
    if not local_path or not os.path.exists(local_path):
        raise HTTPException(status_code=404, detail="Video file not found")

    from fastapi.responses import FileResponse
    return FileResponse(local_path, media_type="video/mp4", filename=f"{task_id}.mp4")

@router.get("/thumbnail/{task_id}")
async def get_thumbnail(task_id: str, storage: StorageService = Depends(get_storage)):
    """Get video thumbnail."""
    task = storage.get_task(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    thumbnail_path = task.get("thumbnail_path")
    if not thumbnail_path or not os.path.exists(thumbnail_path):
        raise HTTPException(status_code=404, detail="Thumbnail not found")

    return FileResponse(thumbnail_path, media_type="image/jpeg")

@router.post("/tasks/{task_id}/download")
async def download_video(
    task_id: str,
    storage: StorageService = Depends(get_storage)
):
    """Download video to user's output directory."""
    task = storage.get_task(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    if task.get("status") != TaskStatus.SUCCEEDED.value:
        raise HTTPException(status_code=400, detail="Task not completed")

    video_url = task.get("video_url")
    if not video_url:
        raise HTTPException(status_code=404, detail="Video URL not found")

    settings = storage.load_settings()
    output_dir = os.path.expanduser(settings.get("output_directory", "~/Videos/Seedance"))
    os.makedirs(output_dir, exist_ok=True)

    # Generate filename
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    prompt_preview = task.get("prompt", "video")[:20].replace("/", "_").replace("\\", "_")
    filename = f"seedance_{timestamp}_{prompt_preview}.mp4"
    dest_path = os.path.join(output_dir, filename)

    # Download from cloud URL
    import requests as req
    response = req.get(video_url, stream=True)
    if response.status_code != 200:
        raise HTTPException(status_code=500, detail="Failed to download video from cloud")

    with open(dest_path, 'wb') as f:
        for chunk in response.iter_content(chunk_size=8192):
            f.write(chunk)

    return {"success": True, "path": dest_path}
