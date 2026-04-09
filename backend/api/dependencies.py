import os
from services.storage import StorageService
from services.generator import GeneratorService

def get_storage() -> StorageService:
    return StorageService()

def get_generator(storage: StorageService = None) -> GeneratorService:
    if storage is None:
        storage = get_storage()
    settings = storage.load_settings()
    api_key = settings.get("api_key") or os.getenv("ARK_API_KEY", "")
    model_id = settings.get("model_endpoint_id") or os.getenv("ARK_MODEL_ID")
    return GeneratorService(api_key, model_id)
