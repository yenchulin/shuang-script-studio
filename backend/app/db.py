from collections.abc import Iterator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import get_settings


class Base(DeclarativeBase):
    pass


_engine = None
_SessionLocal = None


def init_engine(url: str | None = None):
    global _engine, _SessionLocal
    url = url or get_settings().database_url
    kwargs = {"pool_pre_ping": True}
    if url.startswith("sqlite"):
        kwargs = {"connect_args": {"check_same_thread": False}}
    _engine = create_engine(url, **kwargs)
    _SessionLocal = sessionmaker(bind=_engine, expire_on_commit=False)
    return _engine


def get_engine():
    if _engine is None:
        init_engine()
    return _engine


def get_db() -> Iterator[Session]:
    if _SessionLocal is None:
        init_engine()
    db = _SessionLocal()
    try:
        yield db
    finally:
        db.close()


def create_all():
    from . import models  # noqa: F401

    from sqlalchemy import text

    engine = get_engine()
    if engine.dialect.name == "postgresql":
        # Several uvicorn workers start at once; serialize schema setup so they don't race.
        with engine.connect() as lock_conn:
            lock_conn.execute(text("SELECT pg_advisory_lock(727001)"))
            try:
                Base.metadata.create_all(engine)
                _add_missing_columns(engine)
            finally:
                lock_conn.execute(text("SELECT pg_advisory_unlock(727001)"))
                lock_conn.commit()
    else:
        Base.metadata.create_all(engine)
        _add_missing_columns(engine)


# Columns added after the first release. create_all() doesn't alter existing tables,
# so add them here. Replace with Alembic once the schema changes more often.
_LATE_COLUMNS = {
    "scripts": {
        "version": "INTEGER NOT NULL DEFAULT 1",
        "last_editor": "VARCHAR(100) NOT NULL DEFAULT ''",
        "model_profile_id": "INTEGER REFERENCES model_profiles(id) ON DELETE SET NULL",
        "latency_ms": "INTEGER",
        "input_tokens": "INTEGER",
        "output_tokens": "INTEGER",
        "initial_error_count": "INTEGER",
        "initial_warning_count": "INTEGER",
    },
}


def _add_missing_columns(engine) -> None:
    from sqlalchemy import inspect, text

    insp = inspect(engine)
    with engine.begin() as conn:
        for table, cols in _LATE_COLUMNS.items():
            if not insp.has_table(table):
                continue
            existing = {c["name"] for c in insp.get_columns(table)}
            for name, ddl in cols.items():
                if name not in existing:
                    conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {ddl}"))
