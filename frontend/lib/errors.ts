export class ApiError extends Error {
  status: number;
  code: string;
  detail: string;
  fields?: Record<string, string>;

  constructor(params: {
    status: number;
    code: string;
    detail: string;
    fields?: Record<string, string>;
  }) {
    super(params.detail);
    this.name = "ApiError";
    this.status = params.status;
    this.code = params.code;
    this.detail = params.detail;
    this.fields = params.fields;
  }
}

const CODE_MESSAGES: Record<string, string> = {
  UNAUTHENTICATED: "Your session expired. Please sign in again.",
  FORBIDDEN: "You do not have permission to perform this action.",
  NOT_FOUND: "The requested item could not be found.",
  VALIDATION_ERROR: "Please check the highlighted fields and try again.",
  EMAIL_TAKEN: "An account with that email already exists.",
  EVENT_FULL: "This event is full.",
  ALREADY_REGISTERED: "You are already registered for this event.",
  NOT_REGISTERED: "You do not have an active registration for this event.",
  VENUE_CONFLICT: "That venue is already booked for this time.",
  EVENT_CANCELLED: "This event has been cancelled.",
  RATE_LIMITED: "Too many requests. Please wait a moment and try again.",
  AGENT_ERROR: "The assistant is busy, please try again in a moment.",
  INTERNAL_ERROR: "Something went wrong on our end. Please try again.",
  NETWORK_ERROR: "Cannot reach the server. Please check your connection.",
};

export function toUserMessage(err: unknown): string {
  if (err instanceof ApiError) {
    return CODE_MESSAGES[err.code] ?? err.detail ?? "An unexpected error occurred.";
  }
  if (err instanceof Error) {
    if (err.name === "AbortError") {
      return "The request timed out. Please try again.";
    }
    return err.message || "Cannot reach the server.";
  }
  return "An unexpected error occurred.";
}
