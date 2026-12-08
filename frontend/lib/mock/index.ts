import type {
  AgentRunDetail,
  AgentRunSummary,
  ChatRequest,
  ChatResponse,
  ChatStep,
  DashboardStats,
  EventCreate,
  EventOut,
  EventUpdate,
  HealthResponse,
  LoginInput,
  LoginResponse,
  Page,
  RegisterInput,
  RegistrationOut,
  Role,
  UserOut,
  VenueAvailabilityOut,
  VenueCreate,
  VenueOut,
  VenueUpdate,
} from "@/lib/types";
import { ApiError } from "@/lib/errors";
import { getStoredToken } from "@/lib/auth-storage";
import { mockStore, type MockUserRecord } from "@/lib/mock/store";

let latencyEnabled = typeof process === "undefined" || process.env.NODE_ENV !== "test";

export function setMockLatencyEnabled(enabled: boolean): void {
  latencyEnabled = enabled;
}

async function simulateDelay(): Promise<void> {
  if (!latencyEnabled) return;
  const ms = 300 + Math.floor(Math.random() * 400);
  await new Promise((resolve) => setTimeout(resolve, ms));
}

function checkInjectedError(): void {
  if (typeof window === "undefined") return;
  const params = new URLSearchParams(window.location.search);
  const code = params.get("mockError");
  if (!code) return;
  const statusMap: Record<string, number> = {
    UNAUTHENTICATED: 401,
    FORBIDDEN: 403,
    NOT_FOUND: 404,
    VALIDATION_ERROR: 422,
    EVENT_FULL: 409,
    ALREADY_REGISTERED: 409,
    VENUE_CONFLICT: 409,
    RATE_LIMITED: 429,
    AGENT_ERROR: 502,
    INTERNAL_ERROR: 500,
  };
  throw new ApiError({
    status: statusMap[code] ?? 500,
    code,
    detail: `Simulated error (${code})`,
  });
}

function getCurrentMockUser(): MockUserRecord {
  const token = getStoredToken();
  if (!token || !token.startsWith("mock-jwt-")) {
    throw new ApiError({ status: 401, code: "UNAUTHENTICATED", detail: "Not authenticated" });
  }
  const userId = Number(token.replace("mock-jwt-", ""));
  const user = mockStore.users.find((u) => u.id === userId);
  if (!user) {
    throw new ApiError({ status: 401, code: "UNAUTHENTICATED", detail: "Invalid session" });
  }
  return user;
}

export const mockApi = {
  health: {
    async check(): Promise<HealthResponse> {
      await simulateDelay();
      return { status: "ok" };
    },
  },

  auth: {
    async register(input: RegisterInput): Promise<UserOut> {
      await simulateDelay();
      checkInjectedError();
      const email = input.email.trim().toLowerCase();
      if (mockStore.users.some((u) => u.email.toLowerCase() === email)) {
        throw new ApiError({
          status: 409,
          code: "EMAIL_TAKEN",
          detail: "An account with that email already exists",
          fields: { email: "Email is already registered" },
        });
      }
      const user: MockUserRecord = {
        id: mockStore.users.length + 1,
        name: input.name.trim(),
        email,
        role: "USER",
        password: input.password,
        created_at: new Date().toISOString(),
      };
      mockStore.users.push(user);
      return mockStore.toUserOut(user);
    },

    async login(input: LoginInput): Promise<LoginResponse> {
      await simulateDelay();
      checkInjectedError();
      const email = input.email.trim().toLowerCase();
      const user = mockStore.users.find((u) => u.email.toLowerCase() === email);
      if (!user || user.password !== input.password) {
        throw new ApiError({
          status: 401,
          code: "UNAUTHENTICATED",
          detail: "Invalid email or password",
        });
      }
      return {
        access_token: `mock-jwt-${user.id}`,
        token_type: "bearer",
        user: mockStore.toUserOut(user),
      };
    },

    async me(): Promise<UserOut> {
      await simulateDelay();
      checkInjectedError();
      const user = getCurrentMockUser();
      return mockStore.toUserOut(user);
    },
  },

  events: {
    async listPublic(limit = 4): Promise<EventOut[]> {
      await simulateDelay();
      const today = new Date().toISOString().slice(0, 10);
      return mockStore.events
        .filter((e) => e.status === "SCHEDULED" && e.date >= today)
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(0, limit)
        .map((e) => mockStore.toEventOut(e));
    },

    async list(params?: {
      keyword?: string;
      date_from?: string;
      date_to?: string;
      venue_id?: number;
      status?: string;
      page?: number;
      page_size?: number;
    }): Promise<Page<EventOut>> {
      await simulateDelay();
      checkInjectedError();
      const user = getCurrentMockUser();
      let list = mockStore.events.slice();
      if (params?.keyword) {
        const kw = params.keyword.toLowerCase();
        list = list.filter(
          (e) => e.title.toLowerCase().includes(kw) || e.description.toLowerCase().includes(kw)
        );
      }
      if (params?.date_from) {
        list = list.filter((e) => e.date >= params.date_from!);
      }
      if (params?.date_to) {
        list = list.filter((e) => e.date <= params.date_to!);
      }
      if (params?.venue_id) {
        list = list.filter((e) => e.venue_id === params.venue_id);
      }
      if (params?.status) {
        list = list.filter((e) => e.status === params.status);
      }
      list.sort((a, b) => a.date.localeCompare(b.date));
      const out = list.map((e) => mockStore.toEventOut(e, user.id));
      return mockStore.paginate(out, params?.page ?? 1, params?.page_size ?? 20);
    },

    async get(id: number): Promise<EventOut> {
      await simulateDelay();
      checkInjectedError();
      const user = getCurrentMockUser();
      const ev = mockStore.events.find((e) => e.id === id);
      if (!ev) {
        throw new ApiError({ status: 404, code: "NOT_FOUND", detail: "Event not found" });
      }
      return mockStore.toEventOut(ev, user.id);
    },

    async create(data: EventCreate): Promise<EventOut> {
      await simulateDelay();
      checkInjectedError();
      const user = getCurrentMockUser();
      return mockStore.createEvent(user, data);
    },

    async update(id: number, data: EventUpdate): Promise<EventOut> {
      await simulateDelay();
      checkInjectedError();
      const user = getCurrentMockUser();
      return mockStore.updateEvent(user, id, data);
    },

    async cancel(id: number): Promise<EventOut> {
      await simulateDelay();
      checkInjectedError();
      const user = getCurrentMockUser();
      return mockStore.cancelEvent(user, id);
    },
  },

  venues: {
    async list(params?: { q?: string; page?: number; page_size?: number }): Promise<Page<VenueOut>> {
      await simulateDelay();
      checkInjectedError();
      getCurrentMockUser();
      let list = mockStore.venues.slice();
      if (params?.q) {
        const q = params.q.toLowerCase();
        list = list.filter(
          (v) => v.name.toLowerCase().includes(q) || v.location.toLowerCase().includes(q)
        );
      }
      return mockStore.paginate(list, params?.page ?? 1, params?.page_size ?? 20);
    },

    async get(id: number): Promise<VenueOut> {
      await simulateDelay();
      checkInjectedError();
      getCurrentMockUser();
      const venue = mockStore.venues.find((v) => v.id === id);
      if (!venue) {
        throw new ApiError({ status: 404, code: "NOT_FOUND", detail: "Venue not found" });
      }
      return venue;
    },

    async create(data: VenueCreate): Promise<VenueOut> {
      await simulateDelay();
      checkInjectedError();
      const user = getCurrentMockUser();
      return mockStore.createVenue(user, data);
    },

    async update(id: number, data: VenueUpdate): Promise<VenueOut> {
      await simulateDelay();
      checkInjectedError();
      const user = getCurrentMockUser();
      return mockStore.updateVenue(user, id, data);
    },

    async availability(id: number, start: string, end: string): Promise<VenueAvailabilityOut> {
      await simulateDelay();
      checkInjectedError();
      getCurrentMockUser();
      return mockStore.checkVenueAvailability(id, start, end);
    },
  },

  registrations: {
    async register(eventId: number): Promise<RegistrationOut> {
      await simulateDelay();
      checkInjectedError();
      const user = getCurrentMockUser();
      return mockStore.registerForEvent(user.id, eventId);
    },

    async cancel(eventId: number): Promise<RegistrationOut> {
      await simulateDelay();
      checkInjectedError();
      const user = getCurrentMockUser();
      return mockStore.cancelRegistration(user.id, eventId);
    },

    async listForEvent(eventId: number): Promise<RegistrationOut[]> {
      await simulateDelay();
      checkInjectedError();
      const user = getCurrentMockUser();
      if (user.role !== "ADMIN") {
        throw new ApiError({ status: 403, code: "FORBIDDEN", detail: "Admin access required" });
      }
      const ev = mockStore.events.find((e) => e.id === eventId);
      if (!ev) {
        throw new ApiError({ status: 404, code: "NOT_FOUND", detail: "Event not found" });
      }
      return mockStore.registrations
        .filter((r) => r.event_id === eventId)
        .map((r) => {
          const u = mockStore.users.find((usr) => usr.id === r.user_id);
          return {
            ...r,
            user: u ? mockStore.toUserOut(u) : null,
          };
        });
    },

    async mine(): Promise<RegistrationOut[]> {
      await simulateDelay();
      checkInjectedError();
      const user = getCurrentMockUser();
      return mockStore.registrations
        .filter((r) => r.user_id === user.id)
        .slice()
        .reverse()
        .map((r) => {
          const ev = mockStore.events.find((e) => e.id === r.event_id);
          return {
            ...r,
            event: ev ? mockStore.toEventOut(ev, user.id) : null,
          };
        });
    },
  },

  chat: {
    async send(req: ChatRequest): Promise<ChatResponse> {
      await simulateDelay();
      checkInjectedError();
      const user = getCurrentMockUser();

      let sessionId = req.session_id;
      if (sessionId) {
        const owner = mockStore.sessions.get(sessionId);
        if (owner !== undefined && owner !== user.id) {
          throw new ApiError({ status: 404, code: "NOT_FOUND", detail: "Chat session not found" });
        }
        mockStore.sessions.set(sessionId, user.id);
      } else {
        sessionId = `sess-${Date.now()}`;
        mockStore.sessions.set(sessionId, user.id);
      }

      const lower = req.message.toLowerCase();
      const steps: ChatStep[] = [];
      let reply = "";
      let intent = "general";

      const workshop = mockStore.events.find((e) => e.title.toLowerCase().includes("workshop"));

      if (lower.includes("find") && lower.includes("workshop")) {
        intent = "search_events";
        const matches = mockStore.events
          .filter((e) => e.title.toLowerCase().includes("workshop"))
          .map((e) => mockStore.toEventOut(e, user.id));
        steps.push({
          tool: "search_events",
          input: { keyword: "workshop" },
          output_summary: `Found ${matches.length} matching event(s): ${matches.map((m) => `${m.title} (${m.date} at ${m.time}, ${m.spots_left} spots left)`).join("; ")}`,
          status: "ok",
          latency_ms: 142,
        });
        reply =
          matches.length > 0
            ? `I found **${matches[0].title}** on **${matches[0].date}** at **${matches[0].time}** in **${matches[0].venue.name}** (${matches[0].spots_left} spots remaining). Would you like me to register you?`
            : "I could not find any upcoming workshops.";
      } else if (lower.includes("register") && (lower.includes("workshop") || workshop)) {
        intent = "register_participant";
        const target = workshop ?? mockStore.events[0];
        const startIso = `${target.date}T${target.time}:00`;
        const endIso = new Date(new Date(startIso).getTime() + 2 * 60 * 60 * 1000).toISOString();
        const avail = mockStore.checkVenueAvailability(target.venue_id, startIso, endIso, target.id);
        steps.push({
          tool: "check_venue_availability",
          input: { venue_id: target.venue_id, start: startIso, end: endIso },
          output_summary: `Venue ${avail.available ? "confirmed available" : "has conflicts"}`,
          status: "ok",
          latency_ms: 95,
        });
        try {
          const reg = mockStore.registerForEvent(user.id, target.id);
          steps.push({
            tool: "register_participant",
            input: { event_id: target.id },
            output_summary: `Registered (registration #${reg.id})`,
            status: "ok",
            latency_ms: 164,
          });
          reply = `You're registered for **${target.title}** on **${target.date}** at **${target.time}** (Registration #${reg.id}). You can view or manage it anytime in **My Registrations**.`;
        } catch (err) {
          const apiErr = err instanceof ApiError ? err : null;
          steps.push({
            tool: "register_participant",
            input: { event_id: target.id },
            output_summary: apiErr ? `${apiErr.code}: ${apiErr.detail}` : "Registration failed",
            status: "error",
            latency_ms: 88,
          });
          reply = apiErr
            ? `I couldn't complete your registration: **${apiErr.detail}**.`
            : "I ran into an issue registering you.";
        }
      } else if (lower.includes("cancellation") || lower.includes("policy")) {
        intent = "policy_qa";
        steps.push({
          tool: "search_event_policy",
          input: { query: req.message, top_k: 4 },
          output_summary: "Retrieved 2 chunks from cancellation_policy.md (score 0.91)",
          status: "ok",
          latency_ms: 118,
        });
        reply =
          "According to our **Cancellation Policy** (`cancellation_policy.md`), participants may cancel their registration free of charge up to **48 hours** before the scheduled event start time. If an organiser cancels an event, all active registrations are automatically cancelled and affected attendees are notified.";
      } else {
        intent = "assistant_help";
        reply =
          "I can help you search for upcoming events, check venue availability, register or cancel registrations, and answer questions from our official event policies. Try asking me to **find an AI workshop this weekend** or **explain the cancellation policy**.";
      }

      const runId = `run-${Date.now()}`;
      const totalLatency = steps.reduce((a, s) => a + s.latency_ms, 0) + 210;
      mockStore.agentRuns.unshift({
        run_id: runId,
        session_id: sessionId,
        user_id: user.id,
        user_name: user.name,
        request: req.message,
        intent,
        status: steps.some((s) => s.status === "error") ? "ERROR" : "OK",
        tool_count: steps.length,
        latency_ms: totalLatency,
        created_at: new Date().toISOString(),
        final_response: reply,
        error: null,
        tool_calls: steps.map((s) => ({
          tool: s.tool,
          input: s.input,
          output: { summary: s.output_summary },
          status: s.status === "confirmation_required" ? "pending" : s.status,
          latency_ms: s.latency_ms,
          started_at: new Date().toISOString(),
        })),
      });

      return { reply, steps, run_id: runId, session_id: sessionId };
    },
  },

  dashboard: {
    async stats(): Promise<DashboardStats> {
      await simulateDelay();
      checkInjectedError();
      const user = getCurrentMockUser();
      return mockStore.getDashboardStats(user);
    },
  },

  admin: {
    async listUsers(params?: { q?: string; page?: number; page_size?: number }): Promise<Page<UserOut>> {
      await simulateDelay();
      checkInjectedError();
      const user = getCurrentMockUser();
      if (user.role !== "ADMIN") {
        throw new ApiError({ status: 403, code: "FORBIDDEN", detail: "Admin access required" });
      }
      let list = mockStore.users.map((u) => mockStore.toUserOut(u));
      if (params?.q) {
        const q = params.q.toLowerCase();
        list = list.filter(
          (u) => u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
        );
      }
      return mockStore.paginate(list, params?.page ?? 1, params?.page_size ?? 20);
    },

    async updateUserRole(userId: number, role: Role): Promise<UserOut> {
      await simulateDelay();
      checkInjectedError();
      const user = getCurrentMockUser();
      return mockStore.updateUserRole(user, userId, role);
    },

    async listAgentRuns(params?: {
      status?: string;
      user_id?: number;
      date_from?: string;
      date_to?: string;
      tool?: string;
      page?: number;
      page_size?: number;
    }): Promise<Page<AgentRunSummary>> {
      await simulateDelay();
      checkInjectedError();
      const user = getCurrentMockUser();
      if (user.role !== "ADMIN") {
        throw new ApiError({ status: 403, code: "FORBIDDEN", detail: "Admin access required" });
      }
      let list = mockStore.agentRuns.slice();
      if (params?.status) {
        list = list.filter((r) => r.status.toLowerCase() === params.status!.toLowerCase());
      }
      if (params?.user_id) {
        list = list.filter((r) => r.user_id === params.user_id);
      }
      if (params?.tool) {
        list = list.filter((r) => r.tool_calls.some((tc) => tc.tool === params.tool));
      }
      if (params?.date_from) {
        list = list.filter((r) => r.created_at.slice(0, 10) >= params.date_from!);
      }
      if (params?.date_to) {
        list = list.filter((r) => r.created_at.slice(0, 10) <= params.date_to!);
      }
      const summaries: AgentRunSummary[] = list.map((run) => ({
        run_id: run.run_id,
        session_id: run.session_id,
        user_id: run.user_id,
        user_name: run.user_name,
        request: run.request,
        intent: run.intent,
        status: run.status,
        tool_count: run.tool_count,
        latency_ms: run.latency_ms,
        created_at: run.created_at,
      }));
      return mockStore.paginate(summaries, params?.page ?? 1, params?.page_size ?? 20);
    },

    async getAgentRun(runId: string): Promise<AgentRunDetail> {
      await simulateDelay();
      checkInjectedError();
      const user = getCurrentMockUser();
      if (user.role !== "ADMIN") {
        throw new ApiError({ status: 403, code: "FORBIDDEN", detail: "Admin access required" });
      }
      const run = mockStore.agentRuns.find((r) => r.run_id === runId);
      if (!run) {
        throw new ApiError({ status: 404, code: "NOT_FOUND", detail: "Agent run not found" });
      }
      return run;
    },
  },
};
