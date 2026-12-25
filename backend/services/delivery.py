import hashlib
import hmac
import html
import json
import logging
import os
import time
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlparse

import aiosmtplib
import httpx

logger = logging.getLogger(__name__)


def _sanitize_url(url: str) -> str:
    if not url:
        return "#"
    parsed = urlparse(url.strip())
    if parsed.scheme in ("http", "https"):
        return html.escape(url.strip(), quote=True)
    return "#"


def format_digest_html(watch_topic: str, synthesis: str, items: list) -> str:
    """Load the email template and safely format it with HTML-escaped digest data."""
    safe_topic = html.escape(watch_topic or "")
    safe_synthesis = html.escape(synthesis or "").replace("\n", "<br>")

    try:
        template_path = os.path.join(os.path.dirname(__file__), "..", "templates", "email.html")
        with open(template_path, "r", encoding="utf-8") as f:
            template = f.read()
    except Exception as e:
        logger.error(f"Failed to load email template: {e}")
        return f"<h1>{safe_topic}</h1><p>{safe_synthesis}</p>"

    items_html = ""
    for item in items:
        title = html.escape(item.get("title") or "Intelligence Item")
        url = _sanitize_url(item.get("source_url", ""))
        summary = html.escape(item.get("summary") or "").replace("\n", "<br>")
        impact = html.escape(item.get("impact_note") or "").replace("\n", "<br>")

        items_html += f"""
        <div class="item">
            <h2 class="item-title"><a href="{url}">{title}</a></h2>
            <p class="item-summary">{summary}</p>
            <div class="item-impact">
                <div class="item-impact-title">Impact Analysis</div>
                <p>{impact}</p>
            </div>
        </div>
        """

    rendered = template.replace("{watch_topic}", safe_topic)
    rendered = rendered.replace("{synthesis}", safe_synthesis)
    rendered = rendered.replace("{items_html}", items_html)
    return rendered


def is_email_configured() -> bool:
    """Return True if either Resend API or SMTP credentials + TARGET_EMAIL are configured."""
    target_email = os.environ.get("TARGET_EMAIL")
    if not target_email:
        return False
    if os.environ.get("RESEND_API_KEY"):
        return True
    return all(
        [
            os.environ.get("SMTP_HOST"),
            os.environ.get("SMTP_USER"),
            os.environ.get("SMTP_PASS"),
        ]
    )


async def send_digest_email_async(watch_topic: str, synthesis: str, items: list) -> bool:
    """Format and asynchronously send the digest email via Resend HTTP API (free tier) or SMTP."""
    target_email = os.environ.get("TARGET_EMAIL")
    if not target_email:
        logger.warning(f"TARGET_EMAIL not set. Skipping email delivery for '{watch_topic}'.")
        return False

    html_content = format_digest_html(watch_topic, synthesis, items)
    subject = f"Dispatch Intelligence Digest: {watch_topic}"

    resend_key = os.environ.get("RESEND_API_KEY")
    if resend_key:
        from_email = os.environ.get("RESEND_FROM_EMAIL", "Dispatch Intelligence <onboarding@resend.dev>")
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(
                    "https://api.resend.com/emails",
                    headers={
                        "Authorization": f"Bearer {resend_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "from": from_email,
                        "to": [target_email],
                        "subject": subject,
                        "html": html_content,
                    },
                )
            if 200 <= resp.status_code < 300:
                logger.info(f"Successfully sent digest email via Resend to {target_email}")
                return True
            logger.error(f"Resend delivery failed ({resp.status_code}): {resp.text[:200]}")
        except Exception as e:
            logger.error(f"Resend delivery error: {e}")

    smtp_host = os.environ.get("SMTP_HOST")
    smtp_port = int(os.environ.get("SMTP_PORT", "587"))
    smtp_user = os.environ.get("SMTP_USER")
    smtp_pass = os.environ.get("SMTP_PASS")

    if not all([smtp_host, smtp_user, smtp_pass]):
        logger.warning(f"Email delivery not configured (neither RESEND_API_KEY nor SMTP_*). Skipping '{watch_topic}'.")
        return False

    try:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = smtp_user
        msg["To"] = target_email
        msg.attach(MIMEText(html_content, "html"))

        await aiosmtplib.send(
            msg,
            hostname=smtp_host,
            port=smtp_port,
            username=smtp_user,
            password=smtp_pass,
            start_tls=True,
        )
        logger.info(f"Successfully sent digest email via SMTP to {target_email}")
        return True
    except Exception as e:
        logger.error(f"Failed to send digest email via SMTP: {e}")
        return False


def _mask_webhook_target(url: str) -> str:
    parsed = urlparse(url or "")
    if not parsed.netloc:
        return "webhook"
    return f"{parsed.scheme}://{parsed.netloc}/..."


async def send_slack_webhook(
    webhook_url: str,
    watch_topic: str,
    synthesis: str,
    items: list,
    region: str = "US",
) -> Tuple[bool, str]:
    """Send a Slack Block Kit message to a configured incoming webhook URL."""
    parsed = urlparse((webhook_url or "").strip())
    if parsed.scheme not in ("http", "https"):
        return False, "Invalid Slack webhook URL scheme"

    blocks: List[Dict[str, Any]] = [
        {
            "type": "header",
            "text": {
                "type": "plain_text",
                "text": f"Dispatch ({region}): {watch_topic}"[:150],
            },
        },
        {
            "type": "section",
            "text": {
                "type": "mrkdwn",
                "text": f"*Executive Synthesis*\n{(synthesis or 'No synthesis provided.')[:2800]}",
            },
        },
        {"type": "divider"},
    ]

    for item in items[:5]:
        title = item.get("title") or "Intelligence Item"
        url = item.get("source_url") or ""
        ver = item.get("verification") or {}
        badge = (
            f" `[{ver.get('verified_count', 0)}/{ver.get('total_claims', 0)} verified]`"
            if ver
            else ""
        )
        link_line = f"*<{url}|{title}>*{badge}" if url.startswith(("http://", "https://")) else f"*{title}*{badge}"
        impact = (item.get("impact_note") or item.get("summary") or "")[:400]
        blocks.append(
            {
                "type": "section",
                "text": {"type": "mrkdwn", "text": f"{link_line}\n{impact}"},
            }
        )

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(webhook_url.strip(), json={"blocks": blocks})
            if 200 <= resp.status_code < 300:
                return True, f"HTTP {resp.status_code}"
            return False, f"HTTP {resp.status_code}: {resp.text[:150]}"
    except Exception as e:
        logger.error(f"Slack webhook delivery failed: {e}")
        return False, str(e)[:200]


async def send_signed_webhook(
    webhook_url: str,
    payload: Dict[str, Any],
    secret: Optional[str] = None,
) -> Tuple[bool, str]:
    """POST digest JSON payload with an HMAC-SHA256 X-Dispatch-Signature header."""
    parsed = urlparse((webhook_url or "").strip())
    if parsed.scheme not in ("http", "https"):
        return False, "Invalid webhook URL scheme"

    signing_secret = secret or os.getenv("DISPATCH_WEBHOOK_SECRET", "dispatch-webhook-secret")
    body_bytes = json.dumps(payload, separators=(",", ":"), default=str).encode("utf-8")
    sig = hmac.new(signing_secret.encode("utf-8"), body_bytes, hashlib.sha256).hexdigest()

    headers = {
        "Content-Type": "application/json",
        "X-Dispatch-Signature": f"sha256={sig}",
        "X-Dispatch-Timestamp": str(int(time.time())),
    }

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(webhook_url.strip(), content=body_bytes, headers=headers)
            if 200 <= resp.status_code < 300:
                return True, f"HTTP {resp.status_code}"
            return False, f"HTTP {resp.status_code}: {resp.text[:150]}"
    except Exception as e:
        logger.error(f"Signed webhook delivery failed: {e}")
        return False, str(e)[:200]


async def deliver_multi_channel(
    digest_id: str,
    region: str,
    section_slug: str,
    watch_topic: str,
    synthesis: str,
    items: list,
    delivery_channels: Optional[Dict[str, Any]] = None,
) -> List[Dict[str, Any]]:
    """Dispatch digest across configured channels (Email, Slack, Signed Webhook) and return receipt records."""
    channels = delivery_channels or {"email": True}
    receipts: List[Dict[str, Any]] = []

    if channels.get("email", True):
        target = os.environ.get("TARGET_EMAIL") or "email-unconfigured"
        if not is_email_configured():
            receipts.append({
                "channel": "email",
                "target": target,
                "status": "skipped",
                "detail": "Email env vars not configured (RESEND_API_KEY or SMTP_*)",
            })
        else:
            ok = await send_digest_email_async(watch_topic, synthesis, items)
            receipts.append({
                "channel": "email",
                "target": target,
                "status": "sent" if ok else "failed",
                "detail": "Email sent" if ok else "Email delivery error",
            })

    slack_url = channels.get("slack_webhook")
    if slack_url:
        ok, detail = await send_slack_webhook(slack_url, watch_topic, synthesis, items, region=region)
        receipts.append({
            "channel": "slack",
            "target": _mask_webhook_target(slack_url),
            "status": "sent" if ok else "failed",
            "detail": detail,
        })

    webhook_url = channels.get("webhook_url")
    if webhook_url:
        payload = {
            "event": "digest.delivered",
            "digest_id": digest_id,
            "region": region,
            "section_slug": section_slug,
            "watch_topic": watch_topic,
            "synthesis": synthesis,
            "items": items,
        }
        ok, detail = await send_signed_webhook(webhook_url, payload, secret=channels.get("webhook_secret"))
        receipts.append({
            "channel": "webhook",
            "target": _mask_webhook_target(webhook_url),
            "status": "sent" if ok else "failed",
            "detail": detail,
        })

    return receipts
