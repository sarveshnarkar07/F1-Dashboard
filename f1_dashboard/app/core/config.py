from pydantic_settings import BaseSettings
from typing import List

class Settings(BaseSettings):
    APP_NAME: str = "F1 Analytics API"
    VERSION: str = "1.0.0"
    DEBUG: bool = False
    
    # API settings
    API_V1_STR: str = "/api/v1"
    
    # CORS
    ALLOWED_HOSTS: List[str] = ["*"]
    
    # Cache settings
    CACHE_ENABLED: bool = True
    CACHE_DIR: str = "./f1_cache"
    
    class Config:
        env_file = ".env"

settings = Settings()