"""Async database connection management."""

from __future__ import annotations

from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from config import get_settings

settings = get_settings()

engine = create_async_engine(
    settings.database_url,
    echo=False,
    connect_args={"check_same_thread": False},  # SQLite-specific
)

async_session_factory = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


async def init_db() -> None:
    """Create tables, drop the legacy snapshot profiles table, ensure Default."""

    async with engine.begin() as conn:
        await conn.run_sync(_migrate_schema)

    from database import crud

    await crud.ensure_default_profile()


def _migrate_schema(conn) -> None:
    """Apply the small SQLite-compatible migration before create_all."""
    from sqlalchemy import inspect, text

    from database.models import Base

    inspector = inspect(conn)
    tables = inspector.get_table_names()
    if "task_profiles" in tables:
        columns = {column["name"] for column in inspector.get_columns("task_profiles")}
        if "tasks_json" in columns or "is_default" not in columns:
            # Legacy JSON snapshot profiles are replaced by task membership.
            conn.execute(text("DROP TABLE task_profiles"))

    Base.metadata.create_all(conn)


async def close_db() -> None:
    """Dispose of the engine connection pool."""
    await engine.dispose()


@asynccontextmanager
async def get_session() -> AsyncGenerator[AsyncSession, None]:
    """Provide a transactional database session.

    Usage:
        async with get_session() as session:
            result = await session.execute(select(Task))
    """
    async with async_session_factory() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()
