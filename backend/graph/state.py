from datetime import datetime
from typing import Any, Literal, Optional
from pydantic import BaseModel, Field


class DispatchState(BaseModel):
    section_slug: str
    watch_topic: str
    region: str = "US"
    require_review: bool = True
    since_timestamp: Optional[datetime] = None
    deduplicate: bool = False
    dry_run: bool = False
    raw_docs: list[dict] = Field(default_factory=list)
    rejected_docs: list[dict] = Field(default_factory=list)
    classified_docs: list[dict] = Field(default_factory=list)
    summaries: list[dict] = Field(default_factory=list)
    synthesis: Optional[str] = None
    digest_draft: list[dict] = Field(default_factory=list)
    source_snapshots: dict[str, dict[str, Any]] = Field(default_factory=dict)
    extracted_entities: list[dict] = Field(default_factory=list)
    approval_status: Literal["pending", "approved", "rejected", "edited"] = "pending"
    embedding_filter_skipped: bool = False
    dedup_skipped_count: int = 0
    calibrated_threshold: float = 0.5
    warnings: list[str] = Field(default_factory=list)
    delivered_at: Optional[datetime] = None
