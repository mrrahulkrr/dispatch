"""Phase 2 features: citations/rejected docs, feedback, HITL edit logs, entity mentions, dynamic agents, dedup, telemetry, delivery receipts

Revision ID: 0002_phase2_features
Revises: 0001_phase1_baseline
Create Date: 2026-11-28
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0002_phase2_features"
down_revision: Union[str, Sequence[str], None] = "0001_phase1_baseline"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())
    json_type = sa.JSON().with_variant(postgresql.JSONB(), "postgresql")

    # Extend digests
    digest_cols = {c["name"] for c in inspector.get_columns("digests")}
    if "rejected_docs" not in digest_cols:
        op.add_column("digests", sa.Column("rejected_docs", json_type, nullable=False, server_default="[]"))
    if "source_snapshots" not in digest_cols:
        op.add_column("digests", sa.Column("source_snapshots", json_type, nullable=False, server_default="{}"))

    # Extend scheduled_runs
    sched_cols = {c["name"] for c in inspector.get_columns("scheduled_runs")}
    if "delivery_channels" not in sched_cols:
        op.add_column(
            "scheduled_runs",
            sa.Column("delivery_channels", json_type, nullable=False, server_default='{"email": true}'),
        )

    if "digest_feedback" not in tables:
        op.create_table(
            "digest_feedback",
            sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
            sa.Column("digest_id", sa.Uuid(as_uuid=True), sa.ForeignKey("digests.id", ondelete="CASCADE"), nullable=True),
            sa.Column("item_index", sa.Integer(), nullable=True),
            sa.Column("doc_id", sa.String(), nullable=False),
            sa.Column("title", sa.String(), nullable=False, server_default=""),
            sa.Column("source_url", sa.String(), nullable=False, server_default=""),
            sa.Column("watch_topic", sa.String(), nullable=False),
            sa.Column("section_slug", sa.String(), nullable=False),
            sa.Column("rating", sa.String(), nullable=False),
            sa.Column("doc_snippet", sa.String(), nullable=False, server_default=""),
            sa.Column("similarity_score", sa.Float(), nullable=True),
            sa.Column("promoted_to_golden", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )

    if "hitl_edit_logs" not in tables:
        op.create_table(
            "hitl_edit_logs",
            sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
            sa.Column("run_id", sa.String(), nullable=False),
            sa.Column("section_slug", sa.String(), nullable=False),
            sa.Column("watch_topic", sa.String(), nullable=False),
            sa.Column("action", sa.String(), nullable=False),
            sa.Column("original_synthesis", sa.String(), nullable=True),
            sa.Column("edited_synthesis", sa.String(), nullable=True),
            sa.Column("original_draft", json_type, nullable=False, server_default="[]"),
            sa.Column("edited_draft", json_type, nullable=False, server_default="[]"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )

    if "entity_mentions" not in tables:
        op.create_table(
            "entity_mentions",
            sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
            sa.Column("digest_id", sa.Uuid(as_uuid=True), sa.ForeignKey("digests.id", ondelete="CASCADE"), nullable=False),
            sa.Column("region", sa.String(), nullable=False),
            sa.Column("section_slug", sa.String(), nullable=False),
            sa.Column("watch_topic", sa.String(), nullable=False),
            sa.Column("entity_name", sa.String(), nullable=False),
            sa.Column("entity_type", sa.String(), nullable=False, server_default="topic"),
            sa.Column("entity_key", sa.String(), nullable=False),
            sa.Column("source_url", sa.String(), nullable=False, server_default=""),
            sa.Column("mentioned_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )

    if "agent_configs" not in tables:
        op.create_table(
            "agent_configs",
            sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
            sa.Column("slug", sa.String(), nullable=False, unique=True),
            sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("name", sa.String(), nullable=False),
            sa.Column("region", sa.String(), nullable=False),
            sa.Column("description", sa.String(), nullable=False),
            sa.Column("mcp_tools", json_type, nullable=False, server_default="[]"),
            sa.Column("classify_prompt", sa.String(), nullable=False),
            sa.Column("summary_style", sa.String(), nullable=False),
            sa.Column("default_topics", json_type, nullable=False, server_default="[]"),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("is_builtin", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )

    if "seen_documents" not in tables:
        op.create_table(
            "seen_documents",
            sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
            sa.Column("section_slug", sa.String(), nullable=False),
            sa.Column("watch_topic", sa.String(), nullable=False),
            sa.Column("content_hash", sa.String(), nullable=False),
            sa.Column("doc_id", sa.String(), nullable=False),
            sa.Column("source_url", sa.String(), nullable=False, server_default=""),
            sa.Column("first_seen_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )

    if "run_telemetry" not in tables:
        op.create_table(
            "run_telemetry",
            sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
            sa.Column("run_id", sa.String(), nullable=False),
            sa.Column("section_slug", sa.String(), nullable=False),
            sa.Column("watch_topic", sa.String(), nullable=False),
            sa.Column("node_name", sa.String(), nullable=False),
            sa.Column("provider_used", sa.String(), nullable=True),
            sa.Column("model_name", sa.String(), nullable=True),
            sa.Column("fallback_triggered", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("retry_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("prompt_tokens", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("completion_tokens", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("estimated_usd_cost", sa.Float(), nullable=False, server_default="0"),
            sa.Column("latency_ms", sa.Float(), nullable=False, server_default="0"),
            sa.Column("status", sa.String(), nullable=False, server_default="ok"),
            sa.Column("error_detail", sa.String(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )

    if "delivery_receipts" not in tables:
        op.create_table(
            "delivery_receipts",
            sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
            sa.Column("digest_id", sa.Uuid(as_uuid=True), sa.ForeignKey("digests.id", ondelete="CASCADE"), nullable=False),
            sa.Column("channel", sa.String(), nullable=False),
            sa.Column("target", sa.String(), nullable=False, server_default=""),
            sa.Column("status", sa.String(), nullable=False),
            sa.Column("detail", sa.String(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )


def downgrade() -> None:
    pass
