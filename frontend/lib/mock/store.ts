import type {
  AgentRunDetail,
  AgentRunSummary,
  DashboardStats,
  EventCreate,
  EventOut,
  EventStatus,
  EventUpdate,
  Page,
  RegistrationOut,
  Role,
  UserOut,
  VenueAvailabilityOut,
  VenueCreate,
  VenueOut,
  VenueUpdate,
} from "@/lib/types";
import { ApiError } from "@/lib/errors";

export interface MockUserRecord extends UserOut {
  password: string;
}

export interface MockEventRecord {
  id: number;
  title: string;
  description: string;
  date: string;
  time: string;
  duration_minutes?: number;
  venue_id: number;
  capacity: number;
  status: EventStatus;
  created_by: number;
  poster_url?: string | null;
}

export interface MockRegistrationRecord {
  id: number;
  user_id: number;
  event_id: number;
  registered_at: string;
  status: "REGISTERED" | "CANCELLED";
}

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function comingWeekendDate(): string {
  const d = new Date();
  const day = d.getDay();
  const diff = day === 6 ? 0 : (6 - day + 7) % 7 || 7;
  d.setDate(d.getDate() + diff);
  return d.toISOString().slice(0, 10);
}

function daysAgoIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString();
}

export class MockStore {
  users: MockUserRecord[] = [];
  venues: VenueOut[] = [];
  events: MockEventRecord[] = [];
  registrations: MockRegistrationRecord[] = [];
  agentRuns: AgentRunDetail[] = [];
  sessions: Map<string, number> = new Map();
  private nextIds = { user: 10, venue: 10, event: 30, reg: 50 };

  constructor() {
    this.reset();
  }

  reset(): void {
    this.nextIds = { user: 4, venue: 5, event: 13, reg: 10 };
    this.sessions = new Map();

    this.users = [
      {
        id: 1,
        name: "Admin User",
        email: "admin@example.com",
        role: "ADMIN",
        password: "Admin1234!",
        created_at: daysAgoIso(45),
      },
      {
        id: 2,
        name: "Alex Rivera",
        email: "alex@example.com",
        role: "USER",
        password: "User1234!",
        created_at: daysAgoIso(30),
      },
      {
        id: 3,
        name: "Maya Lin",
        email: "maya@example.com",
        role: "USER",
        password: "User1234!",
        created_at: daysAgoIso(20),
      },
    ];

    this.venues = [
      { id: 1, name: "Main Auditorium", capacity: 120, location: "Building A - Floor 1" },
      { id: 2, name: "Innovation Lab", capacity: 30, location: "Building B - Floor 2" },
      { id: 3, name: "Executive Boardroom", capacity: 18, location: "Building A - Floor 4" },
      { id: 4, name: "Rooftop Terrace", capacity: 60, location: "Building C - Roof" },
    ];

    const weekend = comingWeekendDate();

    this.events = [
      {
        id: 1,
        title: "AI Workshop",
        description:
          "Hands-on workshop building tool-calling AI agents with LangGraph, Groq, and pgvector RAG pipelines.",
        date: weekend,
        time: "10:00",
        venue_id: 2,
        capacity: 25,
        status: "SCHEDULED",
        created_by: 1,
      },
      {
        id: 2,
        title: "Cloud Architecture Summit",
        description: "Deep dive into resilient multi-region cloud systems and observability.",
        date: addDaysIso(2),
        time: "09:30",
        venue_id: 1,
        capacity: 100,
        status: "SCHEDULED",
        created_by: 1,
      },
      {
        id: 3,
        title: "Design Systems Roundtable",
        description: "Aligning design tokens, accessibility, and component libraries across teams.",
        date: addDaysIso(4),
        time: "14:00",
        venue_id: 3,
        capacity: 15,
        status: "SCHEDULED",
        created_by: 1,
      },
      {
        id: 4,
        title: "Founder Networking Mixer",
        description: "Evening networking with product builders, founders, and engineering leads.",
        date: addDaysIso(6),
        time: "18:00",
        venue_id: 4,
        capacity: 50,
        status: "SCHEDULED",
        created_by: 1,
      },
      {
        id: 5,
        title: "Full-Capacity Security Clinic",
        description: "Threat modeling and OWASP API security review (intentionally full for testing).",
        date: addDaysIso(8),
        time: "11:00",
        venue_id: 3,
        capacity: 2,
        status: "SCHEDULED",
        created_by: 1,
      },
      {
        id: 6,
        title: "Product Analytics Bootcamp",
        description: "Instrumenting funnels, cohorts, and retention metrics in modern web apps.",
        date: addDaysIso(10),
        time: "13:00",
        venue_id: 2,
        capacity: 28,
        status: "SCHEDULED",
        created_by: 1,
      },
      {
        id: 7,
        title: "Legacy Migration Briefing",
        description: "Cancelled session on legacy monolith decomposition.",
        date: addDaysIso(12),
        time: "15:00",
        venue_id: 3,
        capacity: 18,
        status: "CANCELLED",
        created_by: 1,
      },
      {
        id: 8,
        title: "Frontend Performance Lab",
        description: "Profiling React Server Components, Core Web Vitals, and bundle budgets.",
        date: addDaysIso(15),
        time: "10:00",
        venue_id: 2,
        capacity: 30,
        status: "SCHEDULED",
        created_by: 1,
      },
      {
        id: 9,
        title: "PostgreSQL & pgvector Internals",
        description: "HNSW indexing, query planning, and transactional locking patterns.",
        date: addDaysIso(18),
        time: "11:00",
        venue_id: 1,
        capacity: 80,
        status: "SCHEDULED",
        created_by: 1,
      },
      {
        id: 10,
        title: "Developer Experience Day",
        description: "CI/CD speedups, local dev containers, and automated contract testing.",
        date: addDaysIso(21),
        time: "09:00",
        venue_id: 1,
        capacity: 110,
        status: "SCHEDULED",
        created_by: 1,
      },
      {
        id: 11,
        title: "API Governance Review",
        description: "Contract-first API design with OpenAPI, Pydantic, and Zod.",
        date: addDaysIso(25),
        time: "16:00",
        venue_id: 3,
        capacity: 18,
        status: "SCHEDULED",
        created_by: 1,
      },
      {
        id: 12,
        title: "Spring Demo Showcase",
        description: "Community demos and lightning talks on the rooftop terrace.",
        date: addDaysIso(28),
        time: "17:30",
        venue_id: 4,
        capacity: 60,
        status: "SCHEDULED",
        created_by: 1,
      },
    ];

    this.registrations = [
      { id: 1, user_id: 2, event_id: 2, registered_at: daysAgoIso(3), status: "REGISTERED" },
      { id: 2, user_id: 2, event_id: 5, registered_at: daysAgoIso(2), status: "REGISTERED" },
      { id: 3, user_id: 3, event_id: 5, registered_at: daysAgoIso(2), status: "REGISTERED" },
      { id: 4, user_id: 3, event_id: 1, registered_at: daysAgoIso(1), status: "REGISTERED" },
      { id: 5, user_id: 2, event_id: 4, registered_at: daysAgoIso(5), status: "CANCELLED" },
    ];

    this.agentRuns = Array.from({ length: 20 }, (_, i) => {
      const idx = 20 - i;
      const isErr = idx === 7 || idx === 15;
      const toolName =
        idx % 3 === 0 ? "search_event_policy" : idx % 2 === 0 ? "register_participant" : "search_events";
      return {
        run_id: `run-mock-${String(idx).padStart(3, "0")}`,
        session_id: `sess-mock-${(idx % 4) + 1}`,
        user_id: idx % 2 === 0 ? 2 : 3,
        user_name: idx % 2 === 0 ? "Alex Rivera" : "Maya Lin",
        request:
          toolName === "search_event_policy"
            ? "What is the cancellation policy?"
            : toolName === "register_participant"
              ? "Register me for the AI Workshop"
              : "Find upcoming workshops",
        intent: toolName === "search_event_policy" ? "policy_qa" : "event_action",
        status: isErr ? "ERROR" : "OK",
        tool_count: toolName === "register_participant" ? 2 : 1,
        latency_ms: 420 + idx * 35,
        created_at: daysAgoIso(Math.floor(i / 3)),
        final_response: isErr
          ? null
          : "Completed your request using the verified EventIQ service tools.",
        error: isErr ? "Upstream rate limit exceeded (429)" : null,
        tool_calls: [
          {
            tool: toolName,
            input: toolName === "search_event_policy" ? { query: "cancellation policy" } : { keyword: "workshop" },
            output: isErr ? { ok: false, error_code: "RATE_LIMITED" } : { ok: true, count: 1 },
            status: isErr ? "error" : "ok",
            latency_ms: 180 + idx * 10,
            started_at: daysAgoIso(Math.floor(i / 3)),
          },
        ],
      };
    });
  }

  toEventOut(ev: MockEventRecord, currentUserId?: number): EventOut {
    const venue = this.venues.find((v) => v.id === ev.venue_id) ?? this.venues[0];
    const registered_count = this.registrations.filter(
      (r) => r.event_id === ev.id && r.status === "REGISTERED"
    ).length;
    const spots_left = Math.max(0, ev.capacity - registered_count);
    const myReg = currentUserId
      ? this.registrations.find(
          (r) => r.event_id === ev.id && r.user_id === currentUserId && r.status === "REGISTERED"
        ) ??
        this.registrations
          .filter((r) => r.event_id === ev.id && r.user_id === currentUserId)
          .at(-1)
      : undefined;

    return {
      ...ev,
      poster_url: ev.poster_url ?? null,
      venue,
      registered_count,
      spots_left,
      my_registration_status: myReg ? myReg.status : null,
    };
  }

  toUserOut(u: MockUserRecord): UserOut {
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      created_at: u.created_at,
    };
  }

  private parseEventWindow(date: string, time: string, duration = 60): { start: number; end: number } {
    const start = new Date(`${date}T${time}:00Z`).getTime();
    const end = start + duration * 60_000;
    return { start, end };
  }

  checkVenueAvailability(
    venueId: number,
    startIso: string,
    endIso: string,
    excludeEventId?: number
  ): VenueAvailabilityOut {
    const venue = this.venues.find((v) => v.id === venueId);
    if (!venue) {
      throw new ApiError({ status: 404, code: "NOT_FOUND", detail: "Venue not found" });
    }
    const zone = /(?:Z|[+-]\d{2}:\d{2})$/i;
    const reqStart = new Date(zone.test(startIso) ? startIso : `${startIso}Z`).getTime();
    const reqEnd = new Date(zone.test(endIso) ? endIso : `${endIso}Z`).getTime();
    if (Number.isNaN(reqStart) || Number.isNaN(reqEnd) || reqEnd <= reqStart) {
      throw new ApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        detail: "End time must be after start time",
      });
    }

    const conflicts = this.events
      .filter((e) => {
        if (e.venue_id !== venueId || e.status !== "SCHEDULED") return false;
        if (excludeEventId && e.id === excludeEventId) return false;
        const win = this.parseEventWindow(e.date, e.time, e.duration_minutes);
        return reqStart < win.end && reqEnd > win.start;
      })
      .map((e) => this.toEventOut(e));

    return { available: conflicts.length === 0, conflicts };
  }

  createEvent(user: MockUserRecord, data: EventCreate): EventOut {
    if (user.role !== "ADMIN") {
      throw new ApiError({ status: 403, code: "FORBIDDEN", detail: "Admin access required" });
    }
    const venue = this.venues.find((v) => v.id === data.venue_id);
    if (!venue) {
      throw new ApiError({ status: 404, code: "NOT_FOUND", detail: "Venue not found" });
    }
    const today = new Date().toISOString().slice(0, 10);
    if (data.date < today) {
      throw new ApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        detail: "Event date cannot be in the past",
        fields: { date: "Date cannot be in the past" },
      });
    }
    if (data.capacity > venue.capacity) {
      throw new ApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        detail: `Event capacity cannot exceed venue capacity (${venue.capacity})`,
        fields: { capacity: `Max capacity for ${venue.name} is ${venue.capacity}` },
      });
    }
    const window = this.parseEventWindow(data.date, data.time, data.duration_minutes);
    const startIso = new Date(window.start).toISOString();
    const endIso = new Date(window.end).toISOString();
    const avail = this.checkVenueAvailability(data.venue_id, startIso, endIso);
    if (!avail.available) {
      throw new ApiError({
        status: 409,
        code: "VENUE_CONFLICT",
        detail: "Venue is already booked during that time",
      });
    }

    const ev: MockEventRecord = {
      id: this.nextIds.event++,
      ...data,
      status: "SCHEDULED",
      created_by: user.id,
    };
    this.events.push(ev);
    return this.toEventOut(ev, user.id);
  }

  updateEvent(user: MockUserRecord, eventId: number, data: EventUpdate): EventOut {
    if (user.role !== "ADMIN") {
      throw new ApiError({ status: 403, code: "FORBIDDEN", detail: "Admin access required" });
    }
    const ev = this.events.find((e) => e.id === eventId);
    if (!ev) {
      throw new ApiError({ status: 404, code: "NOT_FOUND", detail: "Event not found" });
    }
    if (ev.status === "CANCELLED") {
      throw new ApiError({
        status: 409,
        code: "EVENT_CANCELLED",
        detail: "Cannot edit a cancelled event",
      });
    }
    const nextVenueId = data.venue_id ?? ev.venue_id;
    const venue = this.venues.find((v) => v.id === nextVenueId);
    if (!venue) {
      throw new ApiError({ status: 404, code: "NOT_FOUND", detail: "Venue not found" });
    }
    const nextCapacity = data.capacity ?? ev.capacity;
    if (nextCapacity > venue.capacity) {
      throw new ApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        detail: `Event capacity cannot exceed venue capacity (${venue.capacity})`,
        fields: { capacity: `Max capacity for ${venue.name} is ${venue.capacity}` },
      });
    }
    const registeredCount = this.registrations.filter(
      (r) => r.event_id === ev.id && r.status === "REGISTERED"
    ).length;
    if (nextCapacity < registeredCount) {
      throw new ApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        detail: `Cannot reduce capacity below current registrations (${registeredCount})`,
        fields: { capacity: `At least ${registeredCount} required` },
      });
    }

    const nextDate = data.date ?? ev.date;
    const nextTime = data.time ?? ev.time;
    const window = this.parseEventWindow(nextDate, nextTime, data.duration_minutes ?? ev.duration_minutes);
    const startIso = new Date(window.start).toISOString();
    const endIso = new Date(window.end).toISOString();
    const avail = this.checkVenueAvailability(nextVenueId, startIso, endIso, ev.id);
    if (!avail.available) {
      throw new ApiError({
        status: 409,
        code: "VENUE_CONFLICT",
        detail: "Venue is already booked during that time",
      });
    }

    Object.assign(ev, data);
    return this.toEventOut(ev, user.id);
  }

  cancelEvent(user: MockUserRecord, eventId: number): EventOut {
    if (user.role !== "ADMIN") {
      throw new ApiError({ status: 403, code: "FORBIDDEN", detail: "Admin access required" });
    }
    const ev = this.events.find((e) => e.id === eventId);
    if (!ev) {
      throw new ApiError({ status: 404, code: "NOT_FOUND", detail: "Event not found" });
    }
    if (ev.status === "CANCELLED") {
      throw new ApiError({
        status: 409,
        code: "EVENT_CANCELLED",
        detail: "Event is already cancelled",
      });
    }
    ev.status = "CANCELLED";
    for (const r of this.registrations) {
      if (r.event_id === ev.id && r.status === "REGISTERED") {
        r.status = "CANCELLED";
      }
    }
    return this.toEventOut(ev, user.id);
  }

  registerForEvent(userId: number, eventId: number): RegistrationOut {
    const ev = this.events.find((e) => e.id === eventId);
    if (!ev) {
      throw new ApiError({ status: 404, code: "NOT_FOUND", detail: "Event not found" });
    }
    if (ev.status === "CANCELLED") {
      throw new ApiError({
        status: 409,
        code: "EVENT_CANCELLED",
        detail: "Cannot register for a cancelled event",
      });
    }
    const existing = this.registrations.find(
      (r) => r.user_id === userId && r.event_id === eventId && r.status === "REGISTERED"
    );
    if (existing) {
      throw new ApiError({
        status: 409,
        code: "ALREADY_REGISTERED",
        detail: "You are already registered for this event",
      });
    }
    const activeCount = this.registrations.filter(
      (r) => r.event_id === eventId && r.status === "REGISTERED"
    ).length;
    if (activeCount >= ev.capacity) {
      throw new ApiError({
        status: 409,
        code: "EVENT_FULL",
        detail: "This event has reached capacity",
      });
    }

    const reg: MockRegistrationRecord = {
      id: this.nextIds.reg++,
      user_id: userId,
      event_id: eventId,
      registered_at: new Date().toISOString(),
      status: "REGISTERED",
    };
    this.registrations.push(reg);
    return {
      ...reg,
      event: this.toEventOut(ev, userId),
    };
  }

  cancelRegistration(userId: number, eventId: number): RegistrationOut {
    const ev = this.events.find((e) => e.id === eventId);
    if (!ev) {
      throw new ApiError({ status: 404, code: "NOT_FOUND", detail: "Event not found" });
    }
    const existing = this.registrations.find(
      (r) => r.user_id === userId && r.event_id === eventId && r.status === "REGISTERED"
    );
    if (!existing) {
      throw new ApiError({
        status: 404,
        code: "NOT_REGISTERED",
        detail: "No active registration found for this event",
      });
    }
    existing.status = "CANCELLED";
    return {
      ...existing,
      event: this.toEventOut(ev, userId),
    };
  }

  createVenue(user: MockUserRecord, data: VenueCreate): VenueOut {
    if (user.role !== "ADMIN") {
      throw new ApiError({ status: 403, code: "FORBIDDEN", detail: "Admin access required" });
    }
    const venue: VenueOut = { id: this.nextIds.venue++, ...data };
    this.venues.push(venue);
    return venue;
  }

  updateVenue(user: MockUserRecord, venueId: number, data: VenueUpdate): VenueOut {
    if (user.role !== "ADMIN") {
      throw new ApiError({ status: 403, code: "FORBIDDEN", detail: "Admin access required" });
    }
    const venue = this.venues.find((v) => v.id === venueId);
    if (!venue) {
      throw new ApiError({ status: 404, code: "NOT_FOUND", detail: "Venue not found" });
    }
    Object.assign(venue, data);
    return { ...venue };
  }

  updateUserRole(admin: MockUserRecord, targetUserId: number, role: Role): UserOut {
    if (admin.role !== "ADMIN") {
      throw new ApiError({ status: 403, code: "FORBIDDEN", detail: "Admin access required" });
    }
    if (admin.id === targetUserId && role !== "ADMIN") {
      throw new ApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        detail: "You cannot demote yourself",
      });
    }
    const target = this.users.find((u) => u.id === targetUserId);
    if (!target) {
      throw new ApiError({ status: 404, code: "NOT_FOUND", detail: "User not found" });
    }
    target.role = role;
    return this.toUserOut(target);
  }

  getDashboardStats(user: MockUserRecord): DashboardStats {
    const scheduled = this.events.filter((e) => e.status === "SCHEDULED");
    const totalCap = scheduled.reduce((acc, e) => acc + e.capacity, 0);
    const totalReg = scheduled.reduce(
      (acc, e) =>
        acc +
        this.registrations.filter((r) => r.event_id === e.id && r.status === "REGISTERED").length,
      0
    );
    const myReg = this.registrations.filter(
      (r) => r.user_id === user.id && r.status === "REGISTERED"
    ).length;

    const registrations_by_day = Array.from({ length: 30 }, (_, idx) => {
      const d = new Date();
      d.setDate(d.getDate() - (29 - idx));
      const dateStr = d.toISOString().slice(0, 10);
      const count = ((idx * 3 + 2) % 7) + (idx > 24 ? 3 : 0);
      return { date: dateStr, count };
    });

    const upcoming = scheduled
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 5)
      .map((e) => this.toEventOut(e, user.id));

    const venue_health = this.venues.map((v) => {
      const vEvents = scheduled.filter((e) => e.venue_id === v.id);
      const vCap = vEvents.reduce((acc, e) => acc + e.capacity, 0);
      const vReg = vEvents.reduce(
        (acc, e) =>
          acc +
          this.registrations.filter((r) => r.event_id === e.id && r.status === "REGISTERED").length,
        0
      );
      return {
        venue_id: v.id,
        venue_name: v.name,
        utilization_pct: vCap > 0 ? Math.round((vReg / vCap) * 100) : 0,
        booked_events: vEvents.length,
      };
    });

    return {
      total_events: this.events.length,
      upcoming_events: scheduled.length,
      my_registrations: myReg,
      total_registrations: this.registrations.filter((r) => r.status === "REGISTERED").length,
      capacity_utilization_pct: totalCap > 0 ? Math.round((totalReg / totalCap) * 1000) / 10 : 0,
      registrations_by_day,
      upcoming,
      recent_activity: [
        { type: "registration", text: "Alex Rivera registered for Cloud Architecture Summit", at: daysAgoIso(1) },
        { type: "agent", text: "AI Assistant completed policy lookup (cancellation_policy)", at: daysAgoIso(1) },
        { type: "registration", text: "Maya Lin registered for AI Workshop", at: daysAgoIso(2) },
        { type: "event", text: "Admin scheduled Spring Demo Showcase", at: daysAgoIso(3) },
      ],
      venue_health,
      agent_summary:
        user.role === "ADMIN"
          ? {
              runs_today: 6,
              error_rate_pct: 10,
              avg_latency_ms: 685,
            }
          : null,
    };
  }

  paginate<T>(items: T[], page = 1, page_size = 20): Page<T> {
    const start = (page - 1) * page_size;
    return {
      items: items.slice(start, start + page_size),
      total: items.length,
      page,
      page_size,
    };
  }
}

export const mockStore = new MockStore();
