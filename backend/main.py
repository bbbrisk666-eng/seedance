import os
import sys
import argparse

# Handle PyInstaller frozen state
def get_base_path():
    if getattr(sys, 'frozen', False):
        return os.path.dirname(sys.executable)
    return os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

BASE_PATH = get_base_path()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from api.routes import router

app = FastAPI(title="Seedance Client Backend", version="1.0.0")

# CORS for frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:3001", "http://localhost:3002", "http://localhost:3003", "http://localhost:3004", "tauri://localhost"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include API routes
app.include_router(router, prefix="/api")

@app.get("/api/health")
async def health_check():
    return {"status": "ok", "version": "1.0.0"}

@app.on_event("startup")
async def startup():
    # Ensure storage directory exists
    storage_dir = os.path.expanduser("~/.seedance-client")
    os.makedirs(storage_dir, exist_ok=True)
    os.makedirs(os.path.join(storage_dir, "temp"), exist_ok=True)
    os.makedirs(os.path.join(storage_dir, "thumbnails"), exist_ok=True)
    os.makedirs(os.path.join(storage_dir, "last_frames"), exist_ok=True)
    os.makedirs(os.path.join(storage_dir, "archive"), exist_ok=True)

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int, default=8000)
    args = parser.parse_args()

    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=args.port)
