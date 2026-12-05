"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import OverstoryStudioLanding, { type OvsCase } from "@/components/landing/overstory-studio-landing";
import { BRAND } from "@/lib/brand";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";
import { mockApi } from "@/lib/mock";
import type { EventOut } from "@/lib/types";
import { Button } from "@/components/ui/button";

const EVENT_TINTS: [string, string][] = [
  ["#0f2942", "#0ea5e9"],
  ["#3b1d0e", "#f97316"],
  ["#1e1b4b", "#6366f1"],
  ["#064e3b", "#10b981"],
];
const EVENT_MARKS: NonNullable<OvsCase["mark"]>[] = ["watch", "scribe", "knot", "leaf"];

export default function LandingPage() {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const [publicEvents, setPublicEvents] = useState<EventOut[]>([]);

  useEffect(() => {
    let active = true;
    api.events
      .listPublic(4)
      .catch(() => mockApi.events.listPublic(4))
      .then((items) => {
        if (active) setPublicEvents(items);
      })
      .catch(() => {
        if (active) setPublicEvents([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const eventCards: OvsCase[] = publicEvents.map((ev, idx) => ({
    client: ev.venue?.name || "Venue TBA",
    mark: EVENT_MARKS[idx % EVENT_MARKS.length],
    kind: ev.date,
    title: ev.title,
    metric: String(ev.spots_left),
    metricLabel: ev.spots_left === 1 ? "spot left" : "spots left",
    year: ev.time,
    tint: EVENT_TINTS[idx % EVENT_TINTS.length],
    posterUrl: ev.poster_url ?? null,
    href: isAuthenticated
      ? `/events/${ev.id}`
      : `/login?next=${encodeURIComponent(`/events/${ev.id}`)}`,
  }));

  const authActions = (
    <div className="flex items-center gap-2">
      {isAuthenticated ? (
        <Button
          size="sm"
          className="rounded-full bg-sky-500 px-3.5 hover:bg-sky-400 sm:px-4"
          style={{ color: "#020617" }}
          render={<Link href="/dashboard" />}
          nativeButton={false}
        >
          Open dashboard
        </Button>
      ) : (
        <>
          <Button
            size="sm"
            variant="ghost"
            className="hidden rounded-full text-white/90 hover:bg-white/10 hover:text-white sm:inline-flex"
            render={<Link href="/login" />}
            nativeButton={false}
          >
            Sign in
          </Button>
          <Button
            size="sm"
            className="rounded-full bg-sky-500 px-3.5 hover:bg-sky-400 sm:px-4"
            style={{ color: "#020617" }}
            render={<Link href="/register" />}
            nativeButton={false}
          >
            Get started
          </Button>
        </>
      )}
    </div>
  );

  const mobileAuthActions = (
    <div className="flex flex-wrap items-center gap-3">
      {isAuthenticated ? (
        <Button
          size="lg"
          className="rounded-full bg-sky-500 px-6 hover:bg-sky-400"
          style={{ color: "#020617" }}
          render={<Link href="/dashboard" />}
          nativeButton={false}
        >
          Open dashboard
        </Button>
      ) : (
        <>
          <Button
            size="lg"
            variant="outline"
            className="rounded-full border-white/25 px-6 text-white hover:bg-white/10 hover:text-white"
            render={<Link href="/login" />}
            nativeButton={false}
          >
            Sign in
          </Button>
          <Button
            size="lg"
            className="rounded-full bg-sky-500 px-6 hover:bg-sky-400"
            style={{ color: "#020617" }}
            render={<Link href="/register" />}
            nativeButton={false}
          >
            Get started
          </Button>
        </>
      )}
    </div>
  );

  return (
    <div className="dark relative min-h-screen bg-[#070b14] text-white">
      <OverstoryStudioLanding
        brand={BRAND.name}
        season="stage"
        photo="/pexels-wendywei-1387174.jpg"
        rawPhoto
        theme="dark"
        themeToggle={false}
        navEnd={authActions}
        menuEnd={mobileAuthActions}
        className="[--ovs-leaf2:#0ea5e9]"
        status={null}
        links={[
          { label: "Features", href: "#services" },
          { label: "Events", href: "#work" },
          { label: "How it works", href: "#process" },
          { label: "FAQ", href: "#faq" },
        ]}
        hero={{
          lead: "Run live events by just",
          words: ["asking.", "booking.", "scaling.", "selling out."],
          tail: "",
          trusted: "Built for live stages, conferences, venues, and attendees",
          cue: "Scroll to explore the platform",
        }}
        logos={[
          { name: "Main Auditorium", mark: "watch", type: "heavy" },
          { name: "Innovation Lab", mark: "slash", type: "heavy" },
        ]}
        manifesto={{
          kicker: "Center stage",
          text: "EventIQ pairs a live operations console with a tool-calling assistant. [team] Search schedules, verify venue slots, book seats in one click, and get cited answers [chart] straight from your event policies.",
        }}
        stats={[
          { value: 12, label: "events scheduled across 4 venues" },
          { value: 100, suffix: "%", label: "capacity & overlap rules enforced" },
          { value: 2, suffix: " hr", label: "conflict guard per venue slot" },
          { value: 6, label: "indexed policy handbooks" },
        ]}
        services={{
          kicker: "Capabilities",
          title: "Everything you need to run packed rooms.",
          text: "The web UI and the AI assistant execute the exact same backend services, so capacity and venue rules always hold.",
          items: [
            {
              title: "Smart Event Search",
              art: "site",
              time: "Instant",
              text: "Filter by keyword, date range, venue, or status with shareable URLs and live seat counts.",
              tags: ["Keyword", "Date range", "Venue filter", "Spots left"],
            },
            {
              title: "Venue Availability",
              art: "system",
              time: "Zero conflicts",
              text: "Automatic 2-hour overlap detection prevents double-booking across every stage and room.",
              tags: ["Overlap check", "Capacity cap", "Conflict list"],
            },
            {
              title: "One-Click Registration",
              art: "product",
              time: "Row-locked",
              text: "Concurrent-safe booking with capacity limits, duplicate prevention, and instant cancellation.",
              tags: ["Row locking", "Duplicate guard", "Audit log"],
            },
            {
              title: "AI Assistant",
              art: "code",
              time: "Tool-calling",
              text: "Ask in plain English and inspect every tool call—search, availability check, and registration—live.",
              tags: ["Visible steps", "Role-scoped", "Session memory"],
            },
            {
              title: "Policy Answers",
              art: "brand",
              time: "Cited RAG",
              text: "Semantic search over your PDF and markdown policy docs with source citations.",
              tags: ["pgvector", "1024-dim", "Source citations"],
            },
          ],
        }}
        work={{
          kicker: "Upcoming events",
          title: "Explore what's happening next.",
          next: "View more events",
          nextSub: isAuthenticated
            ? "Browse the full event catalog and manage your passes."
            : "Sign in to view all events and reserve your seat.",
          nextCta: isAuthenticated ? "Browse all events" : "Sign in to view all",
          nextHref: isAuthenticated ? "/events" : "/login?next=%2Fevents",
          items: eventCards,
        }}
        process={{
          kicker: "How it works",
          title: "From plain English to confirmed entry.",
          steps: [
            {
              name: "Ask",
              when: "Step 01",
              title: "Describe what you need",
              text: "Type a request like 'Find an AI workshop this weekend' or 'What is the cancellation policy?'",
            },
            {
              name: "Select",
              when: "Step 02",
              title: "Agent picks a tool",
              text: "The assistant selects the right controlled tool—never raw SQL—and binds your authenticated identity.",
            },
            {
              name: "Validate",
              when: "Step 03",
              title: "Backend checks the rules",
              text: "Services enforce capacity, venue overlaps, duplicates, and role permissions atomically in PostgreSQL.",
            },
            {
              name: "Confirm",
              when: "Step 04",
              title: "Get a clear confirmation",
              text: "Receive a structured answer with visible tool steps, latency metrics, and full admin observability.",
            },
          ],
        }}
        quotes={[
          {
            quote:
              "Having the AI assistant call the exact same registration service as the UI means we never worry about overbooking.",
            name: "Operations Lead",
            role: "Event Operations",
            mark: "watch",
          },
          {
            quote:
              "Policy questions used to clog our inbox. Now attendees get cited answers from our handbooks in seconds.",
            name: "Program Manager",
            role: "Attendee Experience",
            mark: "scribe",
          },
          {
            quote:
              "The admin agent-activity log makes inspecting every tool call and latency spike effortless.",
            name: "Platform Engineer",
            role: "Infrastructure",
            mark: "knot",
          },
        ]}
        pricing={null}
        faq={{
          kicker: "FAQ",
          title: "Common questions about EventIQ.",
          text: "Everything from booking rules to how the AI assistant handles your data.",
          items: [
            {
              q: "How do I sign in to try EventIQ?",
              a: "Click Get started to register a new user account, or Sign in with your workspace credentials.",
            },
            {
              q: "Can the AI assistant bypass capacity or venue rules?",
              a: "No. Every tool calls the same backend service functions that enforce capacity, duplicate, and 2-hour venue overlap rules.",
            },
            {
              q: "Where do policy answers come from?",
              a: "Policy questions are answered using semantic search over six official policy documents, with source citations.",
            },
            {
              q: "What is the difference between USER and ADMIN roles?",
              a: "Users can browse events, view venues, manage their own registrations, and chat with the AI assistant. Admins can also create/edit/cancel events, manage venues, update user roles, and inspect agent activity logs.",
            },
          ],
        }}
        cta={{
          title: "Ready to run your next live event?",
          text: "Create an account or sign in to explore the dashboard, event catalog, and AI assistant.",
          button: isAuthenticated ? "Open dashboard" : "Get started",
        }}
        footer={{
          columns: [
            {
              title: "Product",
              links: [
                { label: "Dashboard", href: "/dashboard" },
                { label: "Events", href: "/events" },
                { label: "Venues", href: "/venues" },
                { label: "AI Assistant", href: "/ai-assistant" },
              ],
            },
            {
              title: "Sections",
              links: [
                { label: "Capabilities", href: "#services" },
                { label: "Workflow", href: "#work" },
                { label: "How it works", href: "#process" },
                { label: "FAQ", href: "#faq" },
              ],
            },
            {
              title: "Account",
              links: [
                { label: "Sign in", href: "/login" },
                { label: "Register", href: "/register" },
                { label: "My Registrations", href: "/registrations" },
              ],
            },
          ],
          city: "EventIQ",
          timeZone: "UTC",
          note: "Smart Event Management",
        }}
        email="support@eventiq.local"
        onBook={() => router.push(isAuthenticated ? "/dashboard" : "/register")}
      />
    </div>
  );
}
