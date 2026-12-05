import { z } from "zod";
import {
  AgentRunDetailSchema,
  AgentRunSummarySchema,
  ApiErrorBodySchema,
  ChatResponseSchema,
  DashboardStatsSchema,
  EventOutSchema,
  HealthResponseSchema,
  LoginResponseSchema,
  RegistrationOutSchema,
  UserOutSchema,
  VenueAvailabilityOutSchema,
  VenueOutSchema,
  createPageSchema,
  type AgentRunDetail,
  type AgentRunSummary,
  type ChatRequest,
  type ChatResponse,
  type DashboardStats,
  type EventCreate,
  type EventOut,
  type EventUpdate,
  type HealthResponse,
  type LoginInput,
  type LoginResponse,
  type Page,
  type RegisterInput,
  type RegistrationOut,
  type Role,
  type UserOut,
  type VenueAvailabilityOut,
  type VenueCreate,
  type VenueOut,
  type VenueUpdate,
} from "@/lib/types";
import { ApiError } from "@/lib/errors";
import { clearStoredToken, getStoredToken } from "@/lib/auth-storage";
import { mockApi } from "@/lib/mock";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "/api";

function isMockEnabled(areaFlag?: string): boolean {
  if (areaFlag === "true") return true;
  if (areaFlag === "false") return false;
  return process.env.NEXT_PUBLIC_USE_MOCK !== "false";
}

function buildQuery(params?: Record<string, string | number | undefined>): string {
  if (!params) return "";
  const sp = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== "") {
      sp.set(key, String(val));
    }
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

function validateDev<T>(schema: z.ZodType<T>, data: unknown, endpoint: string): T {
  if (process.env.NODE_ENV !== "production") {
    const parsed = schema.safeParse(data);
    if (!parsed.success) {
      console.error(`[Contract Drift] ${endpoint}:`, parsed.error.flatten());
    }
  }
  return data as T;
}

async function request<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    schema?: z.ZodType<T>;
    timeoutMs?: number;
    skipAuthRedirect?: boolean;
  } = {}
): Promise<T> {
  const { method = "GET", body, schema, timeoutMs = 30_000, skipAuthRedirect = false } = options;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  const token = getStoredToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    if (err instanceof Error && err.name === "AbortError") {
      throw new ApiError({
        status: 408,
        code: "AGENT_ERROR",
        detail: "Request timed out",
      });
    }
    throw new ApiError({
      status: 0,
      code: "NETWORK_ERROR",
      detail: "Cannot reach the server",
    });
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }

  if (!res.ok) {
    const parsedErr = ApiErrorBodySchema.safeParse(json);
    const code = parsedErr.success ? parsedErr.data.code : "INTERNAL_ERROR";
    const detail = parsedErr.success ? parsedErr.data.detail : `Request failed (${res.status})`;
    const fields = parsedErr.success ? parsedErr.data.fields : undefined;

    if (res.status === 401 && !skipAuthRedirect) {
      clearStoredToken();
      if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
        window.location.href = "/login?expired=1";
      }
    }

    throw new ApiError({ status: res.status, code, detail, fields });
  }

  return schema ? validateDev(schema, json, path) : (json as T);
}

export const api = {
  health: {
    check(): Promise<HealthResponse> {
      if (isMockEnabled()) return mockApi.health.check();
      return request("/health", { schema: HealthResponseSchema });
    },
  },

  auth: {
    register(input: RegisterInput): Promise<UserOut> {
      if (isMockEnabled(process.env.NEXT_PUBLIC_MOCK_AUTH)) return mockApi.auth.register(input);
      return request("/auth/register", {
        method: "POST",
        body: input,
        schema: UserOutSchema,
        skipAuthRedirect: true,
      });
    },
    login(input: LoginInput): Promise<LoginResponse> {
      if (isMockEnabled(process.env.NEXT_PUBLIC_MOCK_AUTH)) return mockApi.auth.login(input);
      return request("/auth/login", {
        method: "POST",
        body: input,
        schema: LoginResponseSchema,
        skipAuthRedirect: true,
      });
    },
    me(): Promise<UserOut> {
      if (isMockEnabled(process.env.NEXT_PUBLIC_MOCK_AUTH)) return mockApi.auth.me();
      return request("/auth/me", { schema: UserOutSchema, skipAuthRedirect: true });
    },
  },

  events: {
    listPublic(limit = 4): Promise<EventOut[]> {
      if (isMockEnabled(process.env.NEXT_PUBLIC_MOCK_EVENTS)) {
        return mockApi.events.listPublic(limit);
      }
      return request(`/events/public${buildQuery({ limit })}`, {
        schema: z.array(EventOutSchema),
        skipAuthRedirect: true,
      });
    },
    list(params?: {
      keyword?: string;
      date_from?: string;
      date_to?: string;
      venue_id?: number;
      status?: string;
      page?: number;
      page_size?: number;
    }): Promise<Page<EventOut>> {
      if (isMockEnabled(process.env.NEXT_PUBLIC_MOCK_EVENTS)) return mockApi.events.list(params);
      return request(`/events${buildQuery(params)}`, {
        schema: createPageSchema(EventOutSchema),
      });
    },
    get(id: number): Promise<EventOut> {
      if (isMockEnabled(process.env.NEXT_PUBLIC_MOCK_EVENTS)) return mockApi.events.get(id);
      return request(`/events/${id}`, { schema: EventOutSchema });
    },
    create(data: EventCreate): Promise<EventOut> {
      if (isMockEnabled(process.env.NEXT_PUBLIC_MOCK_EVENTS)) return mockApi.events.create(data);
      return request("/events", { method: "POST", body: data, schema: EventOutSchema });
    },
    update(id: number, data: EventUpdate): Promise<EventOut> {
      if (isMockEnabled(process.env.NEXT_PUBLIC_MOCK_EVENTS)) return mockApi.events.update(id, data);
      return request(`/events/${id}`, { method: "PUT", body: data, schema: EventOutSchema });
    },
    cancel(id: number): Promise<EventOut> {
      if (isMockEnabled(process.env.NEXT_PUBLIC_MOCK_EVENTS)) return mockApi.events.cancel(id);
      return request(`/events/${id}`, { method: "DELETE", schema: EventOutSchema });
    },
  },

  venues: {
    list(params?: { q?: string; page?: number; page_size?: number }): Promise<Page<VenueOut>> {
      if (isMockEnabled(process.env.NEXT_PUBLIC_MOCK_VENUES)) return mockApi.venues.list(params);
      return request(`/venues${buildQuery(params)}`, {
        schema: createPageSchema(VenueOutSchema),
      });
    },
    get(id: number): Promise<VenueOut> {
      if (isMockEnabled(process.env.NEXT_PUBLIC_MOCK_VENUES)) return mockApi.venues.get(id);
      return request(`/venues/${id}`, { schema: VenueOutSchema });
    },
    create(data: VenueCreate): Promise<VenueOut> {
      if (isMockEnabled(process.env.NEXT_PUBLIC_MOCK_VENUES)) return mockApi.venues.create(data);
      return request("/venues", { method: "POST", body: data, schema: VenueOutSchema });
    },
    update(id: number, data: VenueUpdate): Promise<VenueOut> {
      if (isMockEnabled(process.env.NEXT_PUBLIC_MOCK_VENUES)) return mockApi.venues.update(id, data);
      return request(`/venues/${id}`, { method: "PUT", body: data, schema: VenueOutSchema });
    },
    availability(id: number, start: string, end: string): Promise<VenueAvailabilityOut> {
      if (isMockEnabled(process.env.NEXT_PUBLIC_MOCK_VENUES)) {
        return mockApi.venues.availability(id, start, end);
      }
      return request(`/venues/${id}/availability${buildQuery({ start, end })}`, {
        schema: VenueAvailabilityOutSchema,
      });
    },
  },

  registrations: {
    register(eventId: number): Promise<RegistrationOut> {
      if (isMockEnabled(process.env.NEXT_PUBLIC_MOCK_REGISTRATIONS)) {
        return mockApi.registrations.register(eventId);
      }
      return request(`/events/${eventId}/register`, {
        method: "POST",
        schema: RegistrationOutSchema,
      });
    },
    cancel(eventId: number): Promise<RegistrationOut> {
      if (isMockEnabled(process.env.NEXT_PUBLIC_MOCK_REGISTRATIONS)) {
        return mockApi.registrations.cancel(eventId);
      }
      return request(`/events/${eventId}/register`, {
        method: "DELETE",
        schema: RegistrationOutSchema,
      });
    },
    listForEvent(eventId: number): Promise<RegistrationOut[]> {
      if (isMockEnabled(process.env.NEXT_PUBLIC_MOCK_REGISTRATIONS)) {
        return mockApi.registrations.listForEvent(eventId);
      }
      return request(`/events/${eventId}/registrations`, {
        schema: z.array(RegistrationOutSchema),
      });
    },
    mine(): Promise<RegistrationOut[]> {
      if (isMockEnabled(process.env.NEXT_PUBLIC_MOCK_REGISTRATIONS)) {
        return mockApi.registrations.mine();
      }
      return request("/registrations/me", {
        schema: z.array(RegistrationOutSchema),
      });
    },
  },

  chat: {
    send(req: ChatRequest): Promise<ChatResponse> {
      if (isMockEnabled(process.env.NEXT_PUBLIC_MOCK_CHAT)) return mockApi.chat.send(req);
      return request("/chat", {
        method: "POST",
        body: req,
        schema: ChatResponseSchema,
        timeoutMs: 60_000,
      });
    },
  },

  dashboard: {
    stats(): Promise<DashboardStats> {
      if (isMockEnabled(process.env.NEXT_PUBLIC_MOCK_DASHBOARD)) return mockApi.dashboard.stats();
      return request("/dashboard/stats", { schema: DashboardStatsSchema });
    },
  },

  admin: {
    listUsers(params?: { q?: string; page?: number; page_size?: number }): Promise<Page<UserOut>> {
      if (isMockEnabled(process.env.NEXT_PUBLIC_MOCK_ADMIN)) return mockApi.admin.listUsers(params);
      return request(`/admin/users${buildQuery(params)}`, {
        schema: createPageSchema(UserOutSchema),
      });
    },
    updateUserRole(userId: number, role: Role): Promise<UserOut> {
      if (isMockEnabled(process.env.NEXT_PUBLIC_MOCK_ADMIN)) {
        return mockApi.admin.updateUserRole(userId, role);
      }
      return request(`/admin/users/${userId}/role`, {
        method: "PATCH",
        body: { role },
        schema: UserOutSchema,
      });
    },
    listAgentRuns(params?: {
      status?: string;
      user_id?: number;
      date_from?: string;
      date_to?: string;
      tool?: string;
      page?: number;
      page_size?: number;
    }): Promise<Page<AgentRunSummary>> {
      if (isMockEnabled(process.env.NEXT_PUBLIC_MOCK_ADMIN)) {
        return mockApi.admin.listAgentRuns(params);
      }
      return request(`/admin/agent-runs${buildQuery(params)}`, {
        schema: createPageSchema(AgentRunSummarySchema),
      });
    },
    getAgentRun(runId: string): Promise<AgentRunDetail> {
      if (isMockEnabled(process.env.NEXT_PUBLIC_MOCK_ADMIN)) {
        return mockApi.admin.getAgentRun(runId);
      }
      return request(`/admin/agent-runs/${runId}`, {
        schema: AgentRunDetailSchema,
      });
    },
  },
};
