"""Phase 1 baseline: add region/approval_status/created_at to digests and create scheduled_runs

Revision ID: 0001_phase1_baseline
Revises:
Create Date: 2026-11-28
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0001_phase1_baseline"
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())

    json_type = sa.JSON().with_variant(postgresql.JSONB(), "postgresql")

    if "digests" not in tables:
        op.create_table(
            "digests",
            sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
            sa.Column("region", sa.String(), nullable=False, server_default="US"),
            sa.Column("section_slug", sa.String(), nullable=False),
            sa.Column("thread_id", sa.String(), nullable=False),
            sa.Column("watch_topic", sa.String(), nullable=False),
            sa.Column("synthesis", sa.String(), nullable=True),
            sa.Column("digest_draft", json_type, nullable=False),
            sa.Column("approval_status", sa.String(), nullable=False, server_default="approved"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("delivered_at", sa.DateTime(timezone=True), nullable=False),
        )
    else:
        existing_cols = {c["name"] for c in inspector.get_columns("digests")}
        if "region" not in existing_cols:
            op.add_column("digests", sa.Column("region", sa.String(), nullable=False, server_default="US"))
        if "approval_status" not in existing_cols:
            op.add_column(
                "digests",
                sa.Column("approval_status", sa.String(), nullable=False, server_default="approved"),
            )
        if "created_at" not in existing_cols:
            op.add_column(
                "digests",
                sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            )
            op.execute("UPDATE digests SET created_at = delivered_at WHERE delivered_at IS NOT NULL")

    if "scheduled_runs" not in tables:
        op.create_table(
            "scheduled_runs",
            sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
            sa.Column("region", sa.String(), nullable=False),
            sa.Column("section_slug", sa.String(), nullable=False),
            sa.Column("watch_topic", sa.String(), nullable=False),
            sa.Column("schedule_interval", sa.String(), nullable=False),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("last_run_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("last_status", sa.String(), nullable=True),
            sa.Column("last_error", sa.String(), nullable=True),
        )
    else:
        sched_cols = {c["name"] for c in inspector.get_columns("scheduled_runs")}
        if "last_status" not in sched_cols:
            op.add_column("scheduled_runs", sa.Column("last_status", sa.String(), nullable=True))
        if "last_error" not in sched_cols:
            op.add_column("scheduled_runs", sa.Column("last_error", sa.String(), nullable=True))


def downgrade() -> None:
    # Intentionally conservative so pre-existing digests data is never dropped accidentally.
    pass
