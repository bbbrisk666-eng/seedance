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
