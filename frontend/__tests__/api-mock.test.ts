import { beforeEach, describe, expect, it } from "vitest";
import { ApiError, toUserMessage } from "@/lib/errors";
import { clearStoredToken, setStoredToken } from "@/lib/auth-storage";
import { api } from "@/lib/api";
import { mockStore } from "@/lib/mock/store";
import { setMockLatencyEnabled } from "@/lib/mock";

describe("Errors & toUserMessage", () => {
  it("maps known error codes to friendly messages", () => {
    expect(
      toUserMessage(new ApiError({ status: 409, code: "EVENT_FULL", detail: "Full" }))
    ).toBe("This event is full.");
    expect(
      toUserMessage(new ApiError({ status: 409, code: "VENUE_CONFLICT", detail: "Conflict" }))
    ).toBe("That venue is already booked for this time.");
    expect(
      toUserMessage(new ApiError({ status: 401, code: "UNAUTHENTICATED", detail: "Expired" }))
    ).toBe("Your session expired. Please sign in again.");
  });
});

describe("Mock API & Business Rules", () => {
  beforeEach(() => {
    setMockLatencyEnabled(false);
    mockStore.reset();
    clearStoredToken();
  });

  it("registers and logs in a user, then rejects duplicate email", async () => {
    const user = await api.auth.register({
      name: "Test User",
      email: "testuser@example.com",
      password: "Password1",
    });
    expect(user.role).toBe("USER");

    await expect(
      api.auth.register({
        name: "Test User",
        email: "testuser@example.com",
        password: "Password1",
      })
    ).rejects.toMatchObject({ code: "EMAIL_TAKEN", status: 409 });

    const login = await api.auth.login({
      email: "testuser@example.com",
      password: "Password1",
    });
    expect(login.access_token).toContain("mock-jwt-");
  });

  it("enforces event capacity, duplicate registration, and cancellation", async () => {
    // Event 5 is intentionally full (capacity 2, Alex & Maya registered).
    // A third user attempting to register hits EVENT_FULL.
    await api.auth.register({
      name: "Third User",
      email: "third@example.com",
      password: "User1234!",
    });
    const thirdLogin = await api.auth.login({
      email: "third@example.com",
      password: "User1234!",
    });
    setStoredToken(thirdLogin.access_token);

    await expect(api.registrations.register(5)).rejects.toMatchObject({
      code: "EVENT_FULL",
      status: 409,
    });

    const login = await api.auth.login({
      email: "alex@example.com",
      password: "User1234!",
    });
    setStoredToken(login.access_token);

    // Event 1 (AI Workshop) is open
    const reg = await api.registrations.register(1);
    expect(reg.status).toBe("REGISTERED");

    // Duplicate fails
    await expect(api.registrations.register(1)).rejects.toMatchObject({
      code: "ALREADY_REGISTERED",
      status: 409,
    });

    // Cancel succeeds
    const cancelled = await api.registrations.cancel(1);
    expect(cancelled.status).toBe("CANCELLED");
  });

  it("enforces admin-only event creation and 2-hour venue overlap", async () => {
    const userLogin = await api.auth.login({
      email: "alex@example.com",
      password: "User1234!",
    });
    setStoredToken(userLogin.access_token);

    await expect(
      api.events.create({
        title: "Unauthorized Event",
        description: "Should fail",
        date: "2030-01-10",
        time: "10:00",
        venue_id: 1,
        capacity: 10,
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });

    const adminLogin = await api.auth.login({
      email: "admin@example.com",
      password: "Admin1234!",
    });
    setStoredToken(adminLogin.access_token);

    const created = await api.events.create({
      title: "Admin Event",
      description: "Valid event",
      date: "2030-01-10",
      time: "10:00",
      duration_minutes: 120,
      venue_id: 1,
      capacity: 50,
    });
    expect(created.id).toBeGreaterThan(0);
    expect(created.duration_minutes).toBe(120);

    // Overlapping 2-hour slot on same venue fails
    await expect(
      api.events.create({
        title: "Conflicting Event",
        description: "Overlaps 10:00-12:00",
        date: "2030-01-10",
        time: "11:00",
        venue_id: 1,
        capacity: 20,
      })
    ).rejects.toMatchObject({ code: "VENUE_CONFLICT", status: 409 });
  });
});
