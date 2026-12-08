"""Lightweight intent labelling (used for logs/observability and by the offline planner).
The online LLM still chooses tools itself; this label is what appears in the activity log."""
import re

AFFIRM = re.compile(r"^\s*(yes|y|yeah|yep|yup|sure|confirm|confirmed|ok|okay|go ahead|do it|proceed|please do)\b", re.I)
NEGATE = re.compile(r"^\s*(no|n|nope|nah|don'?t|stop|abort|never ?mind|cancel that|leave it)\b", re.I)

RE_CANCEL_REG = re.compile(
    r"(cancel|withdraw|drop|remove)\b.{0,25}\b(my )?(registration|booking|seat|spot|reservation)|unregister|cancel me\b", re.I)
RE_CANCEL_EVENT = re.compile(r"cancel\b.{0,12}\bevent\b|cancel\s+(event\s*)?#\d+|cancel\b.{0,30}\bevent\s*\d+", re.I)
RE_CREATE = re.compile(
    r"\b(create|schedule|add|set up|organi[sz]e|host|plan)\b.{0,40}\b(event|workshop|webinar|seminar|conference|meetup|hackathon|session|bootcamp)", re.I)
RE_UPDATE = re.compile(r"\b(update|change|reschedule|move|edit|rename)\b.{0,30}\bevent\b|\bcapacity of event\b", re.I)
RE_REGISTER = re.compile(r"\b(register|sign me up|sign up|enrol|enroll|book (me|a seat|my seat)|reserve)\b", re.I)
RE_MY_REGS = re.compile(r"my (registrations|bookings)|what am i registered|am i registered|registered (for|in)\b.*\?|events i('m| am) registered", re.I)
RE_POLICY = re.compile(
    r"policy|policies|refund|\brules?\b|\bfaq\b|penalt|no-?show|certificate|waiting ?list|waitlist|\bfee\b|check-?in|"
    r"how early|requirement|what happens (if|when)|allowed to|terms", re.I)
RE_AVAIL = re.compile(r"availab|free slot|seats? left|spots? left|\bis it full\b|how many (seats|spots)", re.I)
RE_DETAILS = re.compile(r"\bdetails?\b|tell me (more )?about|more info|describe|information (on|about)", re.I)
RE_SEARCH = re.compile(r"\b(find|search|show|list|look( for| up)?|any|upcoming|what events|events|workshops?|webinars?|seminars?)\b", re.I)
RE_EVENT_ID = re.compile(r"(?:event\s*#?|#)\s*(\d+)", re.I)


def is_affirmative(text: str) -> bool:
    return bool(AFFIRM.match(text))


def is_negative(text: str) -> bool:
    return bool(NEGATE.match(text))


def detect_intent(text: str, has_pending: bool = False) -> str:
    if has_pending and is_affirmative(text):
        return "CONFIRMATION"
    action = (
        "CANCEL_REGISTRATION" if RE_CANCEL_REG.search(text) else
        "CANCEL_EVENT" if RE_CANCEL_EVENT.search(text) else
        "CREATE_EVENT" if RE_CREATE.search(text) else
        "UPDATE_EVENT" if RE_UPDATE.search(text) else
        "REGISTER" if RE_REGISTER.search(text) else
        "MY_REGISTRATIONS" if RE_MY_REGS.search(text) else None
    )
    policy = bool(RE_POLICY.search(text))
    if action and policy:
        return "HYBRID"
    if action:
        return action
    if policy:
        return "POLICY_QUESTION"
    if RE_AVAIL.search(text):
        return "CHECK_AVAILABILITY"
    if RE_DETAILS.search(text):
        return "EVENT_DETAILS"
    if RE_SEARCH.search(text):
        return "SEARCH_EVENT"
    return "GENERAL"
