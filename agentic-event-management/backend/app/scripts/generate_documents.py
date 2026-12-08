"""Generates the six sample policy PDFs used by the RAG demo: python -m app.scripts.generate_documents"""
from pathlib import Path

from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer

from app.core.config import settings

DOCS: dict[str, tuple[str, list[tuple[str, str]]]] = {
    "event_policy.pdf": ("Event Policy", [
        ("1. Purpose", "This policy describes how events are created, published and run on the Smart Event Management platform. It applies to all administrators who organise events and to all participants who attend them."),
        ("2. Who can create events", "Only users with the ADMIN role may create, update or cancel events. Participants with the USER role can browse events, register and cancel their own registrations."),
        ("3. Event requirements", "Every event must have a title, description, category, start time, end time, a venue and a capacity. The end time must be after the start time. The event capacity must not exceed the capacity of the assigned venue."),
        ("4. Event status", "An event is SCHEDULED when it is open for registration, CANCELLED when an administrator has cancelled it, and COMPLETED after it has taken place. Cancelled and completed events cannot be edited."),
        ("5. Changes to events", "Administrators may change the time, venue or capacity of a scheduled event. The capacity cannot be reduced below the number of confirmed registrations. A change that creates a venue conflict is rejected."),
    ]),
    "registration_policy.pdf": ("Registration Policy", [
        ("1. Eligibility", "Any registered user with an active account may register for a scheduled event that has not started yet. Registration is free unless the event description states otherwise."),
        ("2. One registration per person", "A participant can hold only one active registration for an event. Duplicate registrations are rejected automatically."),
        ("3. Capacity and seats", "Registration is first come, first served. When the number of confirmed registrations reaches the event capacity, the event is full and further registrations are refused. There is no waiting list in the current version."),
        ("4. Confirmation", "After a successful registration the participant receives a confirmation number that is shown on screen and in the My Registrations page. Registration is confirmed immediately; no approval step is required."),
        ("5. Closed registration", "Registration closes when an event starts, is cancelled or is completed. Registration is not possible for events that have already started."),
    ]),
    "cancellation_policy.pdf": ("Cancellation Policy", [
        ("1. Cancelling your registration", "Participants may cancel their own registration at any time before the event starts, from the Registrations page or by asking the AI assistant. The seat is released immediately and can be taken by another participant. The assistant always asks for confirmation before cancelling a registration."),
        ("2. Re-registering", "A participant who cancelled may register again later, as long as seats are still available and the event has not started."),
        ("3. Late cancellation", "Participants are asked to cancel at least 24 hours before the start time so that others can use the seat. Repeated late cancellations may be noted by the organiser."),
        ("4. Cancellation of an event by the organiser", "An administrator can cancel an event. When an event is cancelled, every confirmed registration for it is cancelled automatically and the event is marked CANCELLED. Participants do not need to take any action."),
        ("5. Refunds", "Events on this platform are free by default, so no refunds apply. For paid events, refund rules are stated in the event description and are decided by the organiser."),
    ]),
    "venue_policy.pdf": ("Venue Policy", [
        ("1. Venue bookings", "A venue can host only one scheduled event at a time. The system checks every new or changed event for time overlaps with other scheduled events at the same venue and rejects conflicting bookings."),
        ("2. Venue capacity", "The capacity of an event cannot be larger than the capacity of its venue. Venue capacity is set by an administrator and reflects safe seating limits."),
        ("3. Availability checks", "Administrators and the AI assistant can check whether a venue is free for a requested start and end time before creating an event. Back-to-back events are allowed, because the end of one event may equal the start of the next."),
        ("4. Inactive venues", "A venue that has been deactivated cannot be assigned to new events. A venue that already has events cannot be deleted."),
        ("5. Venue rules", "Organisers must leave the venue clean and finish on time. Food and drink are allowed only where the venue permits it."),
    ]),
    "attendance_policy.pdf": ("Attendance Policy", [
        ("1. Check-in", "Participants should arrive at least 15 minutes before the start time and carry a confirmation number or a registration screenshot."),
        ("2. Punctuality", "Sessions start on time. Participants arriving more than 20 minutes late may be refused entry to workshops with hands-on exercises."),
        ("3. No-shows", "A participant who registers but does not attend and does not cancel is counted as a no-show. Organisers may give priority to other participants for future events after repeated no-shows."),
        ("4. Conduct", "All participants are expected to be respectful. Harassment or disruption can lead to removal from an event and suspension of the account."),
        ("5. Certificates", "Where an event offers a certificate of participation, it is issued only to participants who attended the full session."),
    ]),
    "faq.pdf": ("Frequently Asked Questions", [
        ("How do I register for an event?", "Open the event page and press Register, or ask the AI assistant, for example: Register me for the Generative AI workshop. You will get a confirmation number."),
        ("How do I cancel my registration?", "Go to the Registrations page and press Cancel, or tell the AI assistant to cancel your registration. The assistant asks you to confirm first."),
        ("What happens if an event is full?", "You cannot register for a full event. Check back later in case another participant cancels and releases a seat."),
        ("Can I register for two events at the same time?", "The system does not block overlapping registrations for different events, but you cannot be in two places at once, so please check the schedule."),
        ("Who can create events?", "Only administrators can create, edit and cancel events and venues."),
        ("Is there a registration fee?", "Events are free by default. Any fee is described in the event description."),
        ("Who do I contact for help?", "Contact the event organiser listed on the event page or write to the platform administrator."),
    ]),
}


def generate(target: Path | None = None) -> list[Path]:
    target = target or settings.documents_path
    target.mkdir(parents=True, exist_ok=True)
    styles = getSampleStyleSheet()
    out = []
    for filename, (title, sections) in DOCS.items():
        path = target / filename
        story = [Paragraph(title, styles["Title"]), Spacer(1, 12)]
        for heading, body in sections:
            story += [Paragraph(heading, styles["Heading2"]), Paragraph(body, styles["BodyText"]), Spacer(1, 8)]
        SimpleDocTemplate(str(path), pagesize=A4, title=title).build(story)
        out.append(path)
    return out


if __name__ == "__main__":
    for p in generate():
        print("created", p)
