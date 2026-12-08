import { z } from "zod";

// ============================================================================
// Enums
// ============================================================================

export const RoleSchema = z.enum(["ADMIN", "USER"]);
export type Role = z.infer<typeof RoleSchema>;

export const EventStatusSchema = z.enum(["SCHEDULED", "CANCELLED", "COMPLETED"]);
export type EventStatus = z.infer<typeof EventStatusSchema>;

export const RegistrationStatusSchema = z.enum(["REGISTERED", "CANCELLED"]);
export type RegistrationStatus = z.infer<typeof RegistrationStatusSchema>;

export const ErrorCodeSchema = z.enum([
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "NOT_FOUND",
  "VALIDATION_ERROR",
  "EMAIL_TAKEN",
  "EVENT_FULL",
  "ALREADY_REGISTERED",
  "NOT_REGISTERED",
  "VENUE_CONFLICT",
  "EVENT_CANCELLED",
  "RATE_LIMITED",
  "AGENT_ERROR",
  "INTERNAL_ERROR",
]);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

// ============================================================================
// Pagination & Errors
// ============================================================================

export const ApiErrorBodySchema = z.object({
  detail: z.string(),
  code: z.string(),
  fields: z.record(z.string(), z.string()).optional(),
});
export type ApiErrorBody = z.infer<typeof ApiErrorBodySchema>;

export function createPageSchema<T extends z.ZodTypeAny>(itemSchema: T) {
  return z.object({
    items: z.array(itemSchema),
    total: z.number().int().nonnegative(),
    page: z.number().int().positive(),
    page_size: z.number().int().positive(),
  });
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

// ============================================================================
// Auth & Users
// ============================================================================

export const UserOutSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  email: z.string().email(),
  role: RoleSchema,
  created_at: z.string(),
});
export type UserOut = z.infer<typeof UserOutSchema>;

export const LoginInputSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});
export type LoginInput = z.infer<typeof LoginInputSchema>;

export const RegisterInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100, "Name must be at most 100 characters"),
  email: z.string().trim().email("Enter a valid email address"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .regex(/[A-Za-z]/, "Password must contain at least one letter")
    .regex(/[0-9]/, "Password must contain at least one number"),
});
export type RegisterInput = z.infer<typeof RegisterInputSchema>;

export const LoginResponseSchema = z.object({
  access_token: z.string(),
  token_type: z.literal("bearer"),
  user: UserOutSchema,
});
export type LoginResponse = z.infer<typeof LoginResponseSchema>;

export const UpdateUserRoleInputSchema = z.object({
  role: RoleSchema,
});
export type UpdateUserRoleInput = z.infer<typeof UpdateUserRoleInputSchema>;

// ============================================================================
// Venues
// ============================================================================

export const VenueOutSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  capacity: z.number().int().positive(),
  location: z.string(),
});
export type VenueOut = z.infer<typeof VenueOutSchema>;

export const VenueCreateSchema = z.object({
  name: z.string().trim().min(1, "Venue name is required").max(120),
  capacity: z.coerce.number().int().min(1, "Capacity must be at least 1"),
  location: z.string().trim().min(1, "Location is required").max(200),
});
export type VenueCreate = z.infer<typeof VenueCreateSchema>;

export const VenueUpdateSchema = VenueCreateSchema.partial();
export type VenueUpdate = z.infer<typeof VenueUpdateSchema>;

// ============================================================================
// Events
// ============================================================================

export const EventOutSchema = z.object({
  id: z.number().int(),
  title: z.string(),
  description: z.string(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  duration_minutes: z.number().int().min(1).max(1440).optional(),
  venue_id: z.number().int(),
  venue: VenueOutSchema,
  capacity: z.number().int().positive(),
  registered_count: z.number().int().nonnegative(),
  spots_left: z.number().int().nonnegative(),
  status: EventStatusSchema,
  created_by: z.number().int(),
  poster_url: z.string().nullable().optional(),
  my_registration_status: RegistrationStatusSchema.nullable(),
});
export type EventOut = z.infer<typeof EventOutSchema>;

export const EventCreateSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(150),
  description: z.string().trim().min(1, "Description is required").max(2000),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Time must be HH:MM"),
  duration_minutes: z.coerce.number().int().min(1).max(1440).optional(),
  venue_id: z.coerce.number().int().positive("Select a venue"),
  capacity: z.coerce.number().int().min(1, "Capacity must be at least 1"),
  poster_url: z.string().nullable().optional(),
});
export type EventCreate = z.infer<typeof EventCreateSchema>;

export const EventUpdateSchema = EventCreateSchema.partial().extend({
  status: EventStatusSchema.optional(),
});
export type EventUpdate = z.infer<typeof EventUpdateSchema>;

export const VenueAvailabilityOutSchema = z.object({
  available: z.boolean(),
  conflicts: z.array(EventOutSchema),
});
export type VenueAvailabilityOut = z.infer<typeof VenueAvailabilityOutSchema>;

// ============================================================================
// Registrations
// ============================================================================

export const RegistrationOutSchema = z.object({
  id: z.number().int(),
  user_id: z.number().int(),
  event_id: z.number().int(),
  registered_at: z.string(),
  status: RegistrationStatusSchema,
  event: EventOutSchema.nullable().optional(),
  user: UserOutSchema.nullable().optional(),
});
export type RegistrationOut = z.infer<typeof RegistrationOutSchema>;

// ============================================================================
// AI Chat
// ============================================================================

export const ChatStepSchema = z.object({
  tool: z.string(),
  input: z.record(z.string(), z.unknown()),
  output_summary: z.string(),
  status: z.enum(["ok", "error", "confirmation_required"]),
  latency_ms: z.number().nonnegative(),
});
export type ChatStep = z.infer<typeof ChatStepSchema>;

export const ChatRequestSchema = z.object({
  message: z.string().trim().min(1, "Message cannot be empty").max(1000, "Message max 1000 characters"),
  session_id: z.string().optional(),
});
export type ChatRequest = z.infer<typeof ChatRequestSchema>;

export const ChatResponseSchema = z.object({
  reply: z.string(),
  steps: z.array(ChatStepSchema),
  run_id: z.string(),
  session_id: z.string(),
});
export type ChatResponse = z.infer<typeof ChatResponseSchema>;

// ============================================================================
// Dashboard & Admin Observability
// ============================================================================

export const DashboardStatsSchema = z.object({
  total_events: z.number().int().nonnegative(),
  upcoming_events: z.number().int().nonnegative(),
  my_registrations: z.number().int().nonnegative(),
  total_registrations: z.number().int().nonnegative(),
  capacity_utilization_pct: z.number().nonnegative(),
  registrations_by_day: z.array(
    z.object({
      date: z.string(),
      count: z.number().int().nonnegative(),
    })
  ),
  upcoming: z.array(EventOutSchema),
  recent_activity: z.array(
    z.object({
      type: z.string(),
      text: z.string(),
      at: z.string(),
    })
  ),
  venue_health: z
    .array(
      z.object({
        venue_id: z.number().int(),
        venue_name: z.string(),
        utilization_pct: z.number().nonnegative(),
        booked_events: z.number().int().nonnegative(),
      })
    )
    .optional(),
  agent_summary: z
    .object({
      runs_today: z.number().int().nonnegative(),
      error_rate_pct: z.number().nonnegative(),
      avg_latency_ms: z.number().nonnegative(),
    })
    .nullable()
    .optional(),
});
export type DashboardStats = z.infer<typeof DashboardStatsSchema>;

export const AgentRunSummarySchema = z.object({
  run_id: z.string(),
  session_id: z.string(),
  user_id: z.number().int(),
  user_name: z.string(),
  request: z.string(),
  intent: z.string().nullable(),
  status: z.string(),
  tool_count: z.number().int().nonnegative(),
  latency_ms: z.number().nonnegative(),
  created_at: z.string(),
});
export type AgentRunSummary = z.infer<typeof AgentRunSummarySchema>;

export const AgentToolCallDetailSchema = z.object({
  tool: z.string(),
  input: z.record(z.string(), z.unknown()),
  output: z.union([z.record(z.string(), z.unknown()), z.string()]),
  status: z.enum(["ok", "error", "pending"]),
  latency_ms: z.number().nonnegative(),
  started_at: z.string(),
});
export type AgentToolCallDetail = z.infer<typeof AgentToolCallDetailSchema>;

export const AgentRunDetailSchema = AgentRunSummarySchema.extend({
  final_response: z.string().nullable(),
  error: z.string().nullable(),
  tool_calls: z.array(AgentToolCallDetailSchema),
});
export type AgentRunDetail = z.infer<typeof AgentRunDetailSchema>;

export const PolicySearchResultSchema = z.object({
  content: z.string(),
  source_document: z.string(),
  chunk_index: z.number().int().nonnegative(),
  score: z.number(),
});
export type PolicySearchResult = z.infer<typeof PolicySearchResultSchema>;

export const HealthResponseSchema = z.object({
  status: z.literal("ok"),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
