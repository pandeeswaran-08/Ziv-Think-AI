"""Entrypoint for uvicorn (`uvicorn main:app --host 0.0.0.0 --port 8000 --reload`)."""

from app.main import app  # noqa: F401

if __name__ == "__main__":
    import uvicorn

    from app.config import settings

    uvicorn.run("main:app", host=settings.host, port=settings.port, reload=False)
