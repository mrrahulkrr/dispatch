import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Uuid,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import declarative_base

Base = declarative_base()

# Use PostgreSQL JSONB in production while staying portable for SQLite unit tests
JSONBCompat = JSON().with_variant(JSONB(), "postgresql")


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def default_delivery_channels() -> dict:
    return {"email": True, "slack_webhook": None, "webhook_url": None}


class Digest(Base):
    __tablename__ = "digests"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    region = Column(String, nullable=False, default="US", server_default="US")
    section_slug = Column(String, nullable=False, index=True)
    thread_id = Column(String, nullable=False, index=True)
    watch_topic = Column(String, nullable=False)
    synthesis = Column(String, nullable=True)
    digest_draft = Column(JSONBCompat, nullable=False)
    rejected_docs = Column(JSONBCompat, nullable=False, default=list, server_default="[]")
    source_snapshots = Column(JSONBCompat, nullable=False, default=dict, server_default="{}")
    approval_status = Column(String, nullable=False, default="approved", server_default="approved")
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now())
    delivered_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)


class ScheduledRun(Base):
    __tablename__ = "scheduled_runs"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    region = Column(String, nullable=False)
    section_slug = Column(String, nullable=False)
    watch_topic = Column(String, nullable=False)
    schedule_interval = Column(String, nullable=False)  # e.g., "Twice Daily", "Daily", "Weekly"
    is_active = Column(Boolean, default=True, nullable=False)
    delivery_channels = Column(
        JSONBCompat,
        nullable=False,
        default=default_delivery_channels,
        server_default='{"email": true}',
    )
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now())
    last_run_at = Column(DateTime(timezone=True), nullable=True)
    last_status = Column(String, nullable=True)
    last_error = Column(String, nullable=True)


class DigestFeedback(Base):
    __tablename__ = "digest_feedback"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    digest_id = Column(Uuid(as_uuid=True), ForeignKey("digests.id", ondelete="CASCADE"), nullable=True, index=True)
    item_index = Column(Integer, nullable=True)
    doc_id = Column(String, nullable=False)
    title = Column(String, nullable=False, default="")
    source_url = Column(String, nullable=False, default="")
    watch_topic = Column(String, nullable=False, index=True)
    section_slug = Column(String, nullable=False, index=True)
    rating = Column(String, nullable=False)  # "useful" | "not_relevant" | "recovered_false_negative"
    doc_snippet = Column(String, nullable=False, default="")
    similarity_score = Column(Float, nullable=True)
    promoted_to_golden = Column(Boolean, nullable=False, default=False, server_default="false")
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now())


class HitlEditLog(Base):
    __tablename__ = "hitl_edit_logs"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    run_id = Column(String, nullable=False, index=True)
    section_slug = Column(String, nullable=False)
    watch_topic = Column(String, nullable=False)
    action = Column(String, nullable=False)  # "approve" | "edit" | "reject"
    original_synthesis = Column(String, nullable=True)
    edited_synthesis = Column(String, nullable=True)
    original_draft = Column(JSONBCompat, nullable=False, default=list)
    edited_draft = Column(JSONBCompat, nullable=False, default=list)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now())


class EntityMention(Base):
    __tablename__ = "entity_mentions"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    digest_id = Column(Uuid(as_uuid=True), ForeignKey("digests.id", ondelete="CASCADE"), nullable=False, index=True)
    region = Column(String, nullable=False)
    section_slug = Column(String, nullable=False)
    watch_topic = Column(String, nullable=False)
    entity_name = Column(String, nullable=False)
    entity_type = Column(String, nullable=False, default="topic")
    entity_key = Column(String, nullable=False, index=True)
    source_url = Column(String, nullable=False, default="")
    mentioned_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now())


class AgentConfigRecord(Base):
    __tablename__ = "agent_configs"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    slug = Column(String, nullable=False, unique=True, index=True)
    version = Column(Integer, nullable=False, default=1)
    name = Column(String, nullable=False)
    region = Column(String, nullable=False)
    description = Column(String, nullable=False)
    mcp_tools = Column(JSONBCompat, nullable=False, default=list)
    classify_prompt = Column(String, nullable=False)
    summary_style = Column(String, nullable=False)
    default_topics = Column(JSONBCompat, nullable=False, default=list)
    is_active = Column(Boolean, nullable=False, default=True)
    is_builtin = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now())
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now())


class SeenDocument(Base):
    __tablename__ = "seen_documents"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    section_slug = Column(String, nullable=False, index=True)
    watch_topic = Column(String, nullable=False, index=True)
    content_hash = Column(String, nullable=False, index=True)
    doc_id = Column(String, nullable=False)
    source_url = Column(String, nullable=False, default="")
    first_seen_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now())


class RunTelemetry(Base):
    __tablename__ = "run_telemetry"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    run_id = Column(String, nullable=False, index=True)
    section_slug = Column(String, nullable=False, index=True)
    watch_topic = Column(String, nullable=False)
    node_name = Column(String, nullable=False)
    provider_used = Column(String, nullable=True)
    model_name = Column(String, nullable=True)
    fallback_triggered = Column(Boolean, nullable=False, default=False)
    retry_count = Column(Integer, nullable=False, default=0)
    prompt_tokens = Column(Integer, nullable=False, default=0)
    completion_tokens = Column(Integer, nullable=False, default=0)
    estimated_usd_cost = Column(Float, nullable=False, default=0.0)
    latency_ms = Column(Float, nullable=False, default=0.0)
    status = Column(String, nullable=False, default="ok")
    error_detail = Column(String, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now())


class DeliveryReceipt(Base):
    __tablename__ = "delivery_receipts"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    digest_id = Column(Uuid(as_uuid=True), ForeignKey("digests.id", ondelete="CASCADE"), nullable=False, index=True)
    channel = Column(String, nullable=False)  # "email" | "slack" | "webhook"
    target = Column(String, nullable=False, default="")
    status = Column(String, nullable=False)  # "sent" | "skipped" | "failed"
    detail = Column(String, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now())
