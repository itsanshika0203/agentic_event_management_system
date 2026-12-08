"""Adapter between tools and Members 1/2's services.

get_services() returns StubServices (fake data, same signatures as the
contract in section 5 of the guide) or RealServices. Switching = set
USE_STUB_SERVICES=false. If a real function name/signature differs, fix it
HERE only - the tools do not change."""
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from typing import Any


def to_plain(obj: Any) -> Any:
    """Turn ORM objects / Pydantic models / dates into JSON-safe values."""
    if obj is None or isinstance(obj, (str, int, float, bool)):
        return obj
    if isinstance(obj, (datetime, date, time)):
        return obj.isoformat()
    if isinstance(obj, Decimal):
        return float(obj)
    if isinstance(obj, dict):
        return {str(k): to_plain(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple, set)):
        return [to_plain(v) for v in obj]
    if hasattr(obj, "model_dump"):
        return to_plain(obj.model_dump())
    if hasattr(obj, "__table__"):
        return {c.name: to_plain(getattr(obj, c.name)) for c in obj.__table__.columns}
    if hasattr(obj, "__dict__"):
        return {k: to_plain(v) for k, v in vars(obj).items() if not k.startswith("_")}
    return str(obj)


class ServiceError(Exception):
    """Clear service-style error (same shape the real services raise)."""

    def __init__(self, detail: str, code: str = "service_error"):
        super().__init__(detail)
        self.detail, self.code = detail, code


# ----------------------------------------------------------------- stubs
def _next_saturday() -> date:
    d = date.today()
    return d + timedelta(days=(5 - d.weekday()) % 7 or 7)


class StubServices:
    """In-memory fake of the Member 1 + Member 2 services (for dev and tests)."""

    def __init__(self) -> None:
        sat = _next_saturday()
        self.venues = {1: {"id": 1, "name": "Hall A", "capacity": 50, "location": "Main Building"},
                       2: {"id": 2, "name": "Hall B", "capacity": 10, "location": "Annex"}}
        self.events: dict[int, dict] = {
            1: {"id": 1, "title": "AI Workshop", "description": "Hands-on intro to AI agents",
                "date": sat.isoformat(), "time": "10:00:00", "venue_id": 1, "capacity": 30,
                "status": "scheduled", "created_by": 1},
            2: {"id": 2, "title": "Python Meetup", "description": "Monthly Python community meetup",
                "date": (sat + timedelta(days=14)).isoformat(), "time": "18:00:00", "venue_id": 2,
                "capacity": 10, "status": "scheduled", "created_by": 1},
            3: {"id": 3, "title": "Sold Out Data Talk", "description": "Data engineering talk",
                "date": sat.isoformat(), "time": "15:00:00", "venue_id": 2, "capacity": 1,
                "status": "scheduled", "created_by": 1},
        }
        self.registrations: set[tuple[int, int]] = {(99, 3)}  # user 99 filled event 3
        self._next_event_id = 4
        self.policies = [
            {"text": "Registrations can be cancelled free of charge up to 24 hours before the event starts. "
                     "Later cancellations may not be refunded.", "source": "cancellation_policy.pdf"},
            {"text": "Each participant may hold only one registration per event. When an event is full, "
                     "registration is closed.", "source": "registration_rules.pdf"},
            {"text": "Events can be cancelled by organisers; registered participants are notified.",
             "source": "event_cancellation_faq.pdf"},
        ]

    # --- Member 2: events / venues
    def search_events(self, keyword=None, date_from=None, date_to=None, venue_id=None, status=None):
        out = []
        for e in self.events.values():
            text = f"{e['title']} {e['description']}".lower()
            if keyword and not all(w in text for w in keyword.lower().split()):
                continue
            if date_from and e["date"] < date_from.isoformat():
                continue
            if date_to and e["date"] > date_to.isoformat():
                continue
            if venue_id and e["venue_id"] != venue_id:
                continue
            if status and e["status"] != status:
                continue
            out.append(dict(e))
        return out

    def get_event(self, event_id):
        if event_id not in self.events:
            raise ServiceError("Event not found", "event_not_found")
        e = dict(self.events[event_id])
        e["registered_count"] = sum(1 for (_, ev) in self.registrations if ev == event_id)
        return e

    def _admin(self, user):
        if getattr(user, "role", None) != "ADMIN":
            raise ServiceError("Admin role required", "forbidden")

    def create_event(self, user, data):
        self._admin(user)
        if data["venue_id"] not in self.venues:
            raise ServiceError("Venue not found", "venue_not_found")
        eid = self._next_event_id
        self._next_event_id += 1
        self.events[eid] = {"id": eid, "description": "", **data, "status": "scheduled", "created_by": user.id}
        return dict(self.events[eid])

    def update_event(self, user, event_id, data):
        self._admin(user)
        self.get_event(event_id)
        self.events[event_id].update(data)
        return dict(self.events[event_id])

    def cancel_event(self, user, event_id):
        self._admin(user)
        self.get_event(event_id)
        self.events[event_id]["status"] = "cancelled"
        return dict(self.events[event_id])

    def check_venue_availability(self, venue_id, start, end):
        if venue_id not in self.venues:
            raise ServiceError("Venue not found", "venue_not_found")
        conflicts = []
        for e in self.events.values():
            if e["venue_id"] != venue_id or e["status"] == "cancelled":
                continue
            s = datetime.fromisoformat(f"{e['date']}T{e['time']}")
            if s < end and start < s + timedelta(hours=2):  # stub: 2h events
                conflicts.append(dict(e))
        return {"available": not conflicts, "conflicts": conflicts}

    # --- Member 1: registrations
    def register(self, user_id, event_id):
        ev = self.get_event(event_id)
        if ev["status"] != "scheduled":
            raise ServiceError("This event is not open for registration", "event_not_open")
        if (user_id, event_id) in self.registrations:
            raise ServiceError("You are already registered for this event", "already_registered")
        if ev["registered_count"] >= ev["capacity"]:
            raise ServiceError("This event is full", "event_full")
        self.registrations.add((user_id, event_id))
        return {"event_id": event_id, "user_id": user_id, "status": "registered"}

    def cancel_registration(self, user_id, event_id):
        if (user_id, event_id) not in self.registrations:
            raise ServiceError("You are not registered for this event", "not_registered")
        self.registrations.discard((user_id, event_id))
        return {"event_id": event_id, "user_id": user_id, "status": "cancelled"}

    def get_registration_status(self, user_id, event_id):
        return {"registered": (user_id, event_id) in self.registrations}

    # --- Member 2: RAG
    def search_event_policy(self, query, top_k=4):
        words = {w for w in query.lower().split() if len(w) > 3}
        scored = sorted(((sum(w in p["text"].lower() or w in p["source"] for w in words), p)
                         for p in self.policies), key=lambda x: -x[0])
        return [dict(p) for score, p in scored if score > 0][:top_k]


# ----------------------------------------------------------------- real
class RealServices:
    """Use the same operations as the REST API in a session per tool call."""

    def search_events(self, **filters):
        from app.api.events import event_response, search_events
        from app.core.database import SessionLocal
        from app.models import EventStatus

        filters["keyword"] = filters.get("keyword") or ""
        if filters.get("status"):
            try:
                filters["status"] = EventStatus(filters["status"].upper())
            except ValueError:
                raise ServiceError("Invalid event status", "invalid_arguments") from None
        with SessionLocal() as db:
            events, _ = search_events(db, **filters)
            return [self._event_data(event_response(event)) for event in events]

    @staticmethod
    def _event_data(response):
        return response.model_dump(mode="json", exclude={"poster_url"})

    def get_event(self, event_id):
        from app.api.events import event_response, get_event
        from app.core.database import SessionLocal

        with SessionLocal() as db:
            return self._event_data(event_response(get_event(db, event_id)))

    def create_event(self, user, data):
        from app.api.events import EventInput, create_event
        from app.core.database import SessionLocal

        with SessionLocal() as db:
            return self._event_data(create_event(EventInput.model_validate(data), user, db))

    def update_event(self, user, event_id, data):
        from app.api.events import EventInput, event_response, get_event, update_event
        from app.core.database import SessionLocal

        with SessionLocal() as db:
            event = get_event(db, event_id, lock=True)
            fields = event_response(event).model_dump()
            return self._event_data(update_event(event_id, EventInput.model_validate({**fields, **data}), user, db))

    def cancel_event(self, user, event_id):
        from app.api.events import cancel_event
        from app.core.database import SessionLocal

        with SessionLocal() as db:
            return self._event_data(cancel_event(event_id, user, db))

    def check_venue_availability(self, venue_id, start, end):
        from app.api.venues import venue_availability
        from app.core.database import SessionLocal

        with SessionLocal() as db:
            result = venue_availability(venue_id, start, end, db)
            return {"available": result["available"], "conflicts": [self._event_data(event) for event in result["conflicts"]]}

    def register(self, user_id, event_id):
        from app.core.database import SessionLocal
        from app.services.registration_service import register

        with SessionLocal() as db:
            return to_plain(register(user_id, event_id, db))

    def cancel_registration(self, user_id, event_id):
        from app.core.database import SessionLocal
        from app.services.registration_service import cancel_registration

        with SessionLocal() as db:
            return to_plain(cancel_registration(user_id, event_id, db))

    def get_registration_status(self, user_id, event_id):
        from app.core.database import SessionLocal
        from app.services.registration_service import get_registration_status

        with SessionLocal() as db:
            return to_plain(get_registration_status(user_id, event_id, db))

    def search_event_policy(self, query, top_k=4):
        from app.core.database import SessionLocal
        from app.rag.retriever import search

        with SessionLocal() as db:
            return [
                {"text": item["content"], "source": item["document"], "page": item["page"]}
                for item in search(db, query, top_k)
            ]


_services: Any = None


def get_services() -> Any:
    global _services
    if _services is None:
        from app.core.config import get_settings
        _services = StubServices() if get_settings().use_stub_services else RealServices()
    return _services


def set_services(svc: Any) -> None:
    """Tests / dev: inject a services object."""
    global _services
    _services = svc
