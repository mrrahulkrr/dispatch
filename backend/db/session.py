import os
import re
from contextlib import asynccontextmanager
from sqlalchemy import create_engine
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from backend.db.models import Base


def normalize_db_url(database_url: str | None = None, sqlalchemy_driver: bool = True) -> str:
    """Normalize a PostgreSQL URL for psycopg3 / SQLAlchemy or raw psycopg pools."""
    url = database_url or os.getenv("DATABASE_URL") or "postgresql://postgres:postgres@localhost:5432/postgres"

    # Remove channel_binding param (unsupported by psycopg conninfo in several environments)
    if "channel_binding" in url:
        url = re.sub(r"([?&])channel_binding=[^&]*&?", r"\1", url)
        url = url.rstrip("?&")

    if sqlalchemy_driver:
        if url.startswith("postgres://"):
            url = url.replace("postgres://", "postgresql+psycopg://", 1)
        elif url.startswith("postgresql://"):
            url = url.replace("postgresql://", "postgresql+psycopg://", 1)
    else:
        if url.startswith("postgres://"):
            url = url.replace("postgres://", "postgresql://", 1)
        elif url.startswith("postgresql+psycopg://"):
            url = url.replace("postgresql+psycopg://", "postgresql://", 1)

    return url


def get_engine(database_url: str | None = None):
    return create_engine(normalize_db_url(database_url, sqlalchemy_driver=True), pool_pre_ping=True)


def get_async_engine(database_url: str | None = None):
    return create_async_engine(normalize_db_url(database_url, sqlalchemy_driver=True), pool_pre_ping=True)


_async_engine = None
_async_session_factory = None
_bound_url = None


def _ensure_async_session_factory():
    global _async_engine, _async_session_factory, _bound_url
    current_url = normalize_db_url(sqlalchemy_driver=True)
    if _async_session_factory is None or _bound_url != current_url:
        _bound_url = current_url
        _async_engine = get_async_engine(current_url)
        _async_session_factory = async_sessionmaker(
            bind=_async_engine, class_=AsyncSession, expire_on_commit=False
        )
    return _async_session_factory


def AsyncSessionLocal() -> AsyncSession:
    """Async session factory for non-blocking FastAPI routes and LangGraph nodes."""
    return _ensure_async_session_factory()()


@asynccontextmanager
async def get_async_session():
    session = AsyncSessionLocal()
    try:
        yield session
    finally:
        await session.close()


def init_db():
    engine = get_engine()
    Base.metadata.create_all(engine)
