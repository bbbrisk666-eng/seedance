from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime
from enum import Enum

class GenerationMode(str, Enum):
    TEXT_TO_VIDEO = "text-to-video"
    ALL_AROUND = "all-around"
    IMAGE_TO_VIDEO = "image-to-video"
    FIRST_LAST_FRAME = "first-last-frame"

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
    batch_id: Optional[str] = None  # Group tasks from same generation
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
