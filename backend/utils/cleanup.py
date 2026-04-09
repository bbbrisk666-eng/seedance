import os
import time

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

    def startup_cleanup(self):
        """Run cleanup on service startup."""
        return self.cleanup_old_files(max_age_hours=24)
