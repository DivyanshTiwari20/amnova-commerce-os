"""
Gemini LLM helper for AMnova Commerce OS.

Primary path: Google Gemini (gemini-2.5-flash-lite) via the google-generativeai
library. The API key can come from (in priority order):
  1. a key passed at request time (the in-app Settings page), or
  2. the GEMINI_API_KEY environment variable / backend/.env.

If no key is configured (or a call fails), we fall back to a deterministic,
clearly-labeled heuristic so the whole multi-agent pipeline still runs
end-to-end. Every result is tagged with `engine` = "gemini" | "fallback" so
the source of each decision is always transparent.
"""

import json
import os
import re

MODEL_NAME = "gemini-2.5-flash-lite"

_genai = None  # cached imported module


def _load_dotenv():
    """Minimal .env loader (stdlib only) so GEMINI_API_KEY is picked up from
    backend/.env without an extra dependency. Existing env vars win."""
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env")
    if not os.path.exists(path):
        return
    with open(path, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, _, value = line.partition("=")
            key, value = key.strip(), value.strip().strip('"').strip("'")
            os.environ.setdefault(key, value)


def _import_genai():
    global _genai
    if _genai is None:
        import google.generativeai as genai

        _genai = genai
    return _genai


def resolve_key(api_key: str | None = None) -> str | None:
    """A request-supplied key wins; otherwise fall back to env / backend/.env."""
    if api_key:
        return api_key.strip()
    _load_dotenv()
    return os.environ.get("GEMINI_API_KEY")


def key_source(api_key: str | None = None) -> str:
    if api_key:
        return "user-provided key"
    if resolve_key():
        return "server key"
    return "no key"


def llm_status(api_key: str | None = None) -> str:
    if resolve_key(api_key):
        return f"Gemini live ({MODEL_NAME}, {key_source(api_key)})"
    return "fallback heuristic (no API key)"


def _model_for(key: str):
    genai = _import_genai()
    genai.configure(api_key=key)
    return genai.GenerativeModel(MODEL_NAME)


def _extract_json(text: str) -> dict:
    """Pull the first JSON object out of an LLM response, tolerating ``` fences."""
    if not text:
        raise ValueError("empty response")
    cleaned = text.strip()
    cleaned = re.sub(r"^```(?:json)?", "", cleaned).strip()
    cleaned = re.sub(r"```$", "", cleaned).strip()
    match = re.search(r"\{.*\}", cleaned, re.DOTALL)
    if not match:
        raise ValueError(f"no JSON object found in: {text[:200]}")
    return json.loads(match.group(0))


def reason_json(prompt: str, fallback: dict, api_key: str | None = None) -> dict:
    """
    Ask Gemini to reason and return a JSON object. The prompt MUST instruct the
    model to reply with JSON only. On any failure we return `fallback` (tagged
    engine="fallback"); on success the parsed dict is tagged engine="gemini".
    """
    key = resolve_key(api_key)
    if not key:
        return {**fallback, "engine": "fallback"}

    try:
        model = _model_for(key)
        response = model.generate_content(
            prompt,
            generation_config={"temperature": 0.2, "response_mime_type": "application/json"},
        )
        data = _extract_json(response.text)
        data["engine"] = "gemini"
        return data
    except Exception as exc:  # pragma: no cover - network / parsing issues
        return {**fallback, "engine": "fallback", "engine_error": str(exc)}


def check_key(api_key: str | None = None) -> dict:
    """Validate a key with one tiny live call. Used by the Settings page."""
    key = resolve_key(api_key)
    if not key:
        return {"ok": False, "engine": "fallback", "message": "No API key provided."}
    try:
        model = _model_for(key)
        model.generate_content("Reply with the single word: ok")
        return {
            "ok": True,
            "engine": "gemini",
            "message": f"Key works — {MODEL_NAME} responded successfully.",
        }
    except Exception as exc:
        return {"ok": False, "engine": "fallback", "message": str(exc)[:400]}
