from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg2://postgres:postgres@localhost:5432/booking"
    jwt_secret: str = "dev-secret-change-me"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 30
    fernet_key: str = "HJDFCJBK10glzZdpCX0rLg6KPqcPTnfXEX7AYthi6RA="  # dev-only, заменить в проде
    telegram_bot_token: str = ""
    telegram_bot_username: str = "booking_platform_dev_bot"
    cors_origins: str = "http://localhost:5173"  # origins через запятую
    uploads_dir: str = "uploads"
    public_base_url: str = "http://localhost:5173"

    model_config = SettingsConfigDict(env_file=".env", env_prefix="BOOKING_")


settings = Settings()
