import os
import json
import tempfile
import sys

# Add backend to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..'))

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

def test_update_task():
    with tempfile.TemporaryDirectory() as tmpdir:
        storage = StorageService(tmpdir)
        storage.add_task({"id": "task-1", "status": "pending", "prompt": "p", "created_at": "2026-04-09T10:00:00Z"})
        storage.update_task("task-1", {"status": "succeeded"})
        task = storage.get_task("task-1")
        assert task["status"] == "succeeded"

def test_delete_task():
    with tempfile.TemporaryDirectory() as tmpdir:
        storage = StorageService(tmpdir)
        storage.add_task({"id": "task-1", "status": "pending", "prompt": "p", "created_at": "2026-04-09T10:00:00Z"})
        storage.delete_task("task-1")
        assert storage.get_task("task-1") is None
