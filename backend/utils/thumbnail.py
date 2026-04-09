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

    def check_ffmpeg(self) -> bool:
        return shutil.which("ffmpeg") is not None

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

    def extract_last_frame(self, video_path: str, task_id: str, duration: int = None) -> str:
        """Extract last frame as thumbnail for continuous generation."""
        if not shutil.which("ffmpeg"):
            return None

        timestamp = f"00:00:0{max(duration - 1, 0)}" if duration else "00:00:04"
        last_frames_dir = os.path.join(self.storage_dir, "last_frames")
        os.makedirs(last_frames_dir, exist_ok=True)
        thumbnail_path = os.path.join(last_frames_dir, f"{task_id}.jpg")

        cmd = ['ffmpeg', '-y', '-i', video_path, '-ss', timestamp, '-vframes', '1', '-q:v', '2', thumbnail_path]

        try:
            subprocess.run(cmd, check=True, capture_output=True)
            return thumbnail_path
        except subprocess.CalledProcessError:
            return None
