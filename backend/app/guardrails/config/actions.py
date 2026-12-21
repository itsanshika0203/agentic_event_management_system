"""Custom NeMo Guardrails actions (pure python, no LLM, ~microseconds)."""
import re

from nemoguardrails.actions import action

# Things that must never be stored in chat history / run logs or sent to the LLM.
_CARD = re.compile(r"\b\d(?:[ -]?\d){12,18}\b")
_SECRET = re.compile(r"(?i)\b(password|passwd|pwd|otp|cvv|pin)\s*(is|:|=)\s*\S+")
_AADHAAR = re.compile(r"\b\d{4}\s\d{4}\s\d{4}\b")
_SSN = re.compile(r"\b\d{3}-\d{2}-\d{4}\b")
# Output only: bulk e-mail / phone dumps (a registration list leaking attendee data).
_EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
_PHONE = re.compile(r"(?<!\w)(?:\+?\d{1,3}[ -]?)?(?:\d[ -]?){9,11}\d(?!\w)")


def _luhn_ok(digits: str) -> bool:
    total, alt = 0, False
    for ch in reversed(digits):
        d = int(ch)
        if alt:
            d = d * 2 - 9 if d * 2 > 9 else d * 2
        total += d
        alt = not alt
    return total % 10 == 0


def mask_text(text: str, *, emails: bool = False) -> tuple[str, list[str]]:
    found: list[str] = []

    def card(m: re.Match) -> str:
        digits = re.sub(r"\D", "", m.group())
        if 13 <= len(digits) <= 19 and _luhn_ok(digits):
            found.append("card")
            return "[CARD]"
        return m.group()

    text = _CARD.sub(card, text)
    for name, pat, repl in (("secret", _SECRET, r"\1 [REDACTED]"), ("aadhaar", _AADHAAR, "[ID]"),
                            ("ssn", _SSN, "[ID]")):
        text, n = pat.subn(repl, text)
        if n:
            found.append(name)
    if emails:
        text, n = _EMAIL.subn("[EMAIL]", text)
        if n:
            found.append("email")
        text, n = _PHONE.subn("[PHONE]", text)
        if n:
            found.append("phone")
    return text, found


@action(name="MaskSensitiveAction")
async def mask_sensitive(text: str = "", emails: bool = False) -> dict:
    masked, found = mask_text(text or "", emails=emails)
    return {"text": masked, "found": found, "changed": masked != (text or "")}
