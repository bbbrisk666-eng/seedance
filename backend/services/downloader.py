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
