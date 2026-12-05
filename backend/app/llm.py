from functools import lru_cache
from openai import OpenAI
from pydantic import BaseModel, ValidationError
from .config import settings
import base64

@lru_cache
def get_client() -> OpenAI:
    if not settings.llm_api_key and not settings.llm_base_url:
        raise RuntimeError("No LLM key set. Add LLM_API_KEY to backend/.env")
    return OpenAI(api_key=settings.llm_api_key or "not-needed",
                  base_url=settings.llm_base_url)

def ask_json(system: str, user: str, schema: type[BaseModel], retries: int = 2):
    client = get_client()
    err = None
    for _ in range(retries + 1):
        kwargs = {}
        if settings.json_mode:
            kwargs["response_format"] = {"type": "json_object"}
        r = client.chat.completions.create(
            model=settings.model,
            temperature=0.4,
            messages=[{"role": "system", "content": system},
                      {"role": "user", "content": user}],
            **kwargs,
        )
        text = r.choices[0].message.content.strip()
        text = text.removeprefix("```json").removeprefix("```").removesuffix("```").strip()
        try:
            return schema.model_validate_json(text)
        except ValidationError as e:
            err = e
            user += f"\n\nYour previous JSON was invalid: {e}. Return corrected JSON only."
    raise RuntimeError(f"LLM returned invalid JSON: {err}")

def ask_text(system: str, messages: list[dict]) -> str:
    client = get_client()
    r = client.chat.completions.create(
        model=settings.model, temperature=0.5,
        messages=[{"role": "system", "content": system}, *messages],
    )
    return (r.choices[0].message.content or "").strip()

def ask_vision(prompt: str, data: bytes, mime: str) -> str:
    client = get_client()
    b64 = base64.b64encode(data).decode()
    r = client.chat.completions.create(
        model=settings.model,
        messages=[{"role": "user", "content": [
            {"type": "text", "text": prompt},
            {"type": "image_url", "image_url": {"url": f"data:{mime};base64,{b64}"}},
        ]}],
    )
    return (r.choices[0].message.content or "").strip()