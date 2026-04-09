import os
import asyncio
from typing import List, Dict, Optional
from volcenginesdkarkruntime import Ark

MODE_MAPPING = {
    "text-to-video": "text2video",
    "all-around": "all_ref",
    "image-to-video": "image2video_first",
    "first-last-frame": "image2video_first_last",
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

        elif backend_mode == "all_ref":
            for url in image_urls[:9]:
                content.append({
                    "type": "image_url",
                    "image_url": {"url": url},
                    "role": "reference_image"
                })
            for url in video_urls[:3]:
                content.append({
                    "type": "video_url",
                    "video_url": {"url": url},
                    "role": "reference_video"
                })
            for url in audio_urls[:3]:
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
