from pydantic import field_validator
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    llm_api_key: str = ""
    llm_base_url: str | None = None
    model: str = "gpt-4o-mini"
    json_mode: bool = True
    database_url: str = "sqlite:///./zenith.db"
    frontend_origin: str = "http://localhost:5173"      # comma-separated list is allowed
    firebase_credentials: str = "firebase-service-account.json"
    firebase_credentials_json: str = ""                  # used on the server instead of a file
    daily_lesson_limit: int = 20
    daily_test_limit: int = 5
    admin_emails: str = ""      

    @field_validator("database_url")
    @classmethod
    def fix_db_url(cls, v: str) -> str:
        if v.startswith("postgres://"):
            v = "postgresql://" + v[len("postgres://"):]
        if v.startswith("postgresql://"):
            v = "postgresql+psycopg://" + v[len("postgresql://"):]
        return v

    class Config:
        env_file = ".env"
        extra = "ignore"

settings = Settings()