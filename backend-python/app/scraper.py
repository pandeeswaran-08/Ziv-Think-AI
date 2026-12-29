from __future__ import annotations

import asyncio
import ipaddress
import re
import socket
from typing import Any
from urllib.parse import urlparse

import httpx
from bs4 import BeautifulSoup

MAX_FETCH_BYTES = 1_500_000
FETCH_TIMEOUT_SEC = 8.0
USER_AGENT = "ZivThinkBot/1.0 (+https://localhost; research-assistant)"

URL_PATTERN = re.compile(r"https?://[^\s<>\"')\]}]+", re.IGNORECASE)


def extract_urls(text: str, limit: int = 2) -> list[str]:
    urls = URL_PATTERN.findall(text or "")
    seen: set[str] = set()
    result: list[str] = []
    for raw in urls:
        cleaned = raw.rstrip(".,;:!?")
        if cleaned not in seen:
            seen.add(cleaned)
            result.append(cleaned)
        if len(result) >= limit:
            break
    return result


def _is_blocked_ip(ip_str: str) -> bool:
    try:
        ip = ipaddress.ip_address(ip_str)
    except ValueError:
        return True
    return (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
    )


async def _validate_public_url(raw_url: str) -> str:
    url = raw_url.strip()
    if not url.startswith(("http://", "https://")):
        raise ValueError("Only http:// and https:// URLs are supported.")

    parsed = urlparse(url)
    host = (parsed.hostname or "").strip().lower()
    if not host:
        raise ValueError("URL must include a valid hostname.")

    if host in {"localhost", "localhost.localdomain"} or host.endswith(".local"):
        raise ValueError("Access to local/internal hosts is blocked for security.")

    # Direct IP literal check
    try:
        ipaddress.ip_address(host)
        if _is_blocked_ip(host):
            raise ValueError("Access to private or loopback IP addresses is blocked.")
        return url
    except ValueError as exc:
        if "blocked" in str(exc):
            raise

    # DNS resolution check (prevents pointing domains at internal IPs)
    loop = asyncio.get_running_loop()
    try:
        infos = await loop.getaddrinfo(host, None)
    except socket.gaierror as exc:
        raise ValueError(f"Could not resolve hostname '{host}'.") from exc

    if not infos:
        raise ValueError(f"No IP addresses found for '{host}'.")

    for info in infos:
        addr = info[4][0]
        if _is_blocked_ip(addr):
            raise ValueError("Target URL resolves to a private or internal IP address.")

    return url


def _extract_readable_text(html: str, fallback_title: str) -> tuple[str, str]:
    try:
        soup = BeautifulSoup(html, "lxml")
    except Exception:
        soup = BeautifulSoup(html, "html.parser")

    for tag in soup(["script", "style", "noscript", "svg", "iframe", "header", "footer", "nav", "aside"]):
        tag.decompose()

    title = fallback_title
    if soup.title and soup.title.string:
        candidate = soup.title.string.strip()
        if candidate:
            title = candidate[:180]

    main_node = soup.find("article") or soup.find("main") or soup.body or soup
    raw_text = main_node.get_text(separator="\n", strip=True)
    lines = [re.sub(r"\s+", " ", line).strip() for line in raw_text.splitlines()]
    cleaned_lines = [line for line in lines if len(line) >= 2]
    text = "\n".join(cleaned_lines)
    text = re.sub(r"\n{3,}", "\n\n", text).strip()
    return title, text[:60_000]


async def fetch_public_webpage(raw_url: str) -> dict[str, Any]:
    url = await _validate_public_url(raw_url)
    parsed = urlparse(url)
    fallback_title = parsed.hostname or url

    async with httpx.AsyncClient(
        timeout=FETCH_TIMEOUT_SEC,
        follow_redirects=False,
        headers={"User-Agent": USER_AGENT, "Accept": "text/html,application/xhtml+xml,text/plain;q=0.9"},
    ) as client:
        current_url = url
        for _ in range(3):
            resp = await client.get(current_url)
            if resp.is_redirect:
                location = resp.headers.get("location")
                if not location:
                    break
                next_url = str(httpx.URL(current_url).join(location))
                current_url = await _validate_public_url(next_url)
                continue

            resp.raise_for_status()
            content_type = resp.headers.get("content-type", "").lower()
            raw_bytes = resp.content[:MAX_FETCH_BYTES]

            if "text/html" in content_type or "application/xhtml+xml" in content_type:
                html = raw_bytes.decode(resp.encoding or "utf-8", errors="replace")
                title, text = _extract_readable_text(html, fallback_title)
            elif "text/plain" in content_type or "application/json" in content_type:
                title = fallback_title
                text = raw_bytes.decode("utf-8", errors="replace").strip()[:60_000]
            else:
                raise ValueError(f"Unsupported content type: {content_type or 'unknown'}.")

            if not text:
                raise ValueError("No readable text found on that page.")

            return {"url": current_url, "title": title, "text": text}

    raise ValueError("Too many redirects while fetching the URL.")


async def search_wikipedia(query: str, lang: str = "en", limit: int = 2) -> list[dict[str, str]]:
    clean_query = query.strip()[:160]
    if not clean_query:
        return []

    wiki_lang = "ta" if lang == "ta" else "en"
    api_url = f"https://{wiki_lang}.wikipedia.org/w/api.php"
    params = {
        "action": "query",
        "generator": "search",
        "gsrsearch": clean_query,
        "gsrlimit": max(1, min(4, limit)),
        "prop": "extracts",
        "exintro": 1,
        "explaintext": 1,
        "exsentences": 5,
        "format": "json",
    }

    try:
        async with httpx.AsyncClient(timeout=6.0, headers={"User-Agent": USER_AGENT}) as client:
            resp = await client.get(api_url, params=params)
            if resp.status_code != 200:
                return []
            data = resp.json()
    except Exception:
        return []

    pages = (data.get("query") or {}).get("pages") or {}
    articles: list[dict[str, str]] = []
    for page in pages.values():
        title = str(page.get("title") or "").strip()
        extract = str(page.get("extract") or "").strip()
        if not title or not extract:
            continue
        page_url = f"https://{wiki_lang}.wikipedia.org/wiki/{title.replace(' ', '_')}"
        articles.append(
            {
                "title": title,
                "summary": extract[:1500],
                "url": page_url,
                "lang": wiki_lang,
            }
        )
    return articles[:limit]
