from pydantic_settings import BaseSettings
from typing import List, Optional


class Settings(BaseSettings):
    # Database
    database_url: str = "sqlite:///./education_system.db"
    
    # OpenAI
    openai_api_key: str = "your-api-key-here"  # Default placeholder
    
    # App Settings
    debug: bool = True
    cors_origins: List[str] = ["*"]  # Allow all origins for local network access
    
    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"
        case_sensitive = False
        extra = "ignore"


settings = Settings()

