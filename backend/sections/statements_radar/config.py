from backend.sections.base import SectionConfig

statements_radar_config = SectionConfig(
    slug="statements-radar",
    name="Statements Radar",
    description="Monitors White House presidential documents, executive orders, and official federal statements.",
    region="US",
    mcp_tools=["search_presidential_documents", "search_federal_register"],
    classify_prompt=(
        "The document is relevant if it represents an official presidential statement, executive order, "
        "memorandum, or policy directive concerning {watch_topic}."
    ),
    summary_style=(
        "Official briefing style. 1. Issuing Authority & Action. 2. Concrete Directives. 3. Effective Timeline."
    ),
    default_topics=["artificial intelligence", "semiconductors", "clean energy"],
)
