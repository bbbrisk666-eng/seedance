import os
import json
from datetime import datetime
from typing import Dict, Any, Optional
from utils.file_lock import locked_file

STORAGE_VERSION = "1.0"
MAX_TASKS = 100

class StorageService:
    def __init__(self, storage_dir: str = None):
        if storage_dir is None:
            storage_dir = os.path.expanduser("~/.seedance-client")
        self.storage_dir = storage_dir
        self.archive_dir = os.path.join(storage_dir, "archive")
        self.settings_file = os.path.join(storage_dir, "user_settings.json")
        self.tasks_file = os.path.join(storage_dir, "task_history.json")
        os.makedirs(storage_dir, exist_ok=True)
        os.makedirs(self.archive_dir, exist_ok=True)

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

    def _archive_task(self, task: Dict):
        """Archive a task to archive directory."""
        archive_file = os.path.join(self.archive_dir, f"{task['id']}.json")
        with open(archive_file, 'w') as f:
            json.dump(task, f, indent=2)

    def load_settings(self) -> Dict[str, Any]:
        if not os.path.exists(self.settings_file):
            return self._init_empty_settings()
        try:
            with locked_file(self.settings_file, "r") as f:
                return json.load(f)
        except (json.JSONDecodeError, FileNotFoundError):
            return self._init_empty_settings()

    def save_settings(self, settings: Dict[str, Any]):
        settings["version"] = STORAGE_VERSION
        with locked_file(self.settings_file, "w") as f:
            json.dump(settings, f, indent=2)

    def load_tasks(self) -> Dict[str, Any]:
        if not os.path.exists(self.tasks_file):
            return self._init_empty_tasks()
        try:
            with locked_file(self.tasks_file, "r") as f:
                return json.load(f)
        except (json.JSONDecodeError, FileNotFoundError):
            return self._init_empty_tasks()

    def add_task(self, task: Dict[str, Any]):
        data = self.load_tasks()
        data["tasks"].append(task)
        # Keep only last 100 tasks, archive the rest
        if len(data["tasks"]) > MAX_TASKS:
            tasks_to_archive = data["tasks"][:-MAX_TASKS]
            for old_task in tasks_to_archive:
                self._archive_task(old_task)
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

    def get_task(self, task_id: str) -> Optional[Dict[str, Any]]:
        data = self.load_tasks()
        for task in data["tasks"]:
            if task["id"] == task_id:
                return task
        # Check archive
        archive_file = os.path.join(self.archive_dir, f"{task_id}.json")
        if os.path.exists(archive_file):
            with open(archive_file, 'r') as f:
                return json.load(f)
        return None

    def get_archived_tasks(self) -> list:
        """List all archived tasks."""
        archives = []
        if os.path.exists(self.archive_dir):
            for filename in os.listdir(self.archive_dir):
                if filename.endswith('.json'):
                    with open(os.path.join(self.archive_dir, filename), 'r') as f:
                        archives.append(json.load(f))
        return archives
