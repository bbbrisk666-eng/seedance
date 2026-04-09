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
        portalocker.lock(file, lock_type)
        yield file
    finally:
        if file:
            try:
                portalocker.unlock(file)
            except Exception:
                pass
            file.close()
