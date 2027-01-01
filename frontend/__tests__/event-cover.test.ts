import { describe, expect, it } from "vitest";
import { coverBackground, coverKind } from "@/lib/event-cover";

describe("event cover theme", () => {
  it("picks a kind from the title", () => {
    expect(coverKind("AI Workshop")).toBe("ai");
    expect(coverKind("Cloud Deployment Clinic")).toBe("cloud");
    expect(coverKind("Accessible Interfaces Workshop")).toBe("design");
    expect(coverKind("Search and Retrieval Lab")).toBe("data");
    expect(coverKind("Build Your First REST API")).toBe("code");
    expect(coverKind("Career Panel: From Campus to Tech")).toBe("career");
    expect(coverKind("Student Clubs Open House")).toBe("community");
    expect(coverKind("Campus Tech Showcase")).toBe("showcase");
    expect(coverKind("Quarterly Planning")).toBe("general");
  });

  it("is deterministic and varies between titles", () => {
    expect(coverBackground("AI Workshop")).toBe(coverBackground("AI Workshop"));
    const set = new Set(["AI Workshop", "Python Data Lab", "Design Thinking Sprint", "Student Clubs Open House", "Career Panel"].map(coverBackground));
    expect(set.size).toBeGreaterThan(1);
  });
});
