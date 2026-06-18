"""
Gemini LLM helper for AMnova Commerce OS.

Primary path: Google Gemini (gemini-2.0-flash) via the google-generativeai
library, reading GEMINI_API_KEY from the environment.

If no key is configured (or a call fails), we fall back to a deterministic,
clearly-labeled heuristic so the whole multi-agent pipeline still runs
end-to-end. Every result is tagged with `engine` = "gemini" | "fallback" so
the source of each decision is always transparent.
"""

import json
import os
import re

MODEL_NAME = "gemini-2.0-flash"

_model = None
_init_error = None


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


def _get_model():
    """Lazily configure and cache the Gemini model. Returns None if unavailable."""
    global _model, _init_error
    if _model is not None or _init_error is not None:
        return _model

    _load_dotenv()
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        _init_error = "GEMINI_API_KEY not set"
        return None

    try:
        import google.generativeai as genai

        genai.configure(api_key=api_key)
        _model = genai.GenerativeModel(MODEL_NAME)
        return _model
    except Exception as exc:  # pragma: no cover - depends on runtime env
        _init_error = f"Gemini init failed: {exc}"
        return None


def gemini_available() -> bool:
    return _get_model() is not None


def llm_status() -> str:
    if gemini_available():
        return f"Gemini live ({MODEL_NAME})"
    return f"fallback heuristic ({_init_error or 'no key'})"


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


def reason_json(prompt: str, fallback: dict) -> dict:
    """
    Ask Gemini to reason and return a JSON object. The prompt MUST instruct the
    model to reply with JSON only. On any failure we return `fallback` (tagged
    engine="fallback"); on success the parsed dict is tagged engine="gemini".
    """
    model = _get_model()
    if model is None:
        return {**fallback, "engine": "fallback"}

    try:
        response = model.generate_content(
            prompt,
            generation_config={"temperature": 0.2, "response_mime_type": "application/json"},
        )
        data = _extract_json(response.text)
        data["engine"] = "gemini"
        return data
    except Exception as exc:  # pragma: no cover - network / parsing issues
        return {**fallback, "engine": "fallback", "engine_error": str(exc)}
