"""Application configuration settings."""


class Settings:
    """Simple configuration class with class-level attributes."""

    DATABASE_PATH: str = "data/payroll.db"
    UPLOAD_DIR: str = "data/uploads"
    OUTPUT_DIR: str = "data/outputs"
    GEMINI_MODEL: str = "gemini-2.5-flash"
    DEFAULT_PF_RATE: float = 0.12
    DEFAULT_ESI_RATE: float = 0.0075
    HOST: str = "0.0.0.0"
    PORT: int = 8000


settings = Settings()
