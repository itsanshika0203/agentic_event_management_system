"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type {
  EventCreate,
  EventUpdate,
  Role,
  VenueCreate,
  VenueUpdate,
} from "@/lib/types";

export const queryKeys = {
  dashboard: ["dashboard", "stats"] as const,
  events: (params?: Record<string, unknown>) => ["events", params ?? {}] as const,
  event: (id: number) => ["events", id] as const,
  eventRegistrations: (id: number) => ["events", id, "registrations"] as const,
  myRegistrations: ["registrations", "me"] as const,
  venues: (params?: Record<string, unknown>) => ["venues", params ?? {}] as const,
  adminUsers: (params?: Record<string, unknown>) => ["admin", "users", params ?? {}] as const,
  agentRuns: (params?: Record<string, unknown>) => ["admin", "agent-runs", params ?? {}] as const,
  agentRun: (runId: string) => ["admin", "agent-runs", runId] as const,
};

export function useDashboardStats() {
  return useQuery({
    queryKey: queryKeys.dashboard,
    queryFn: () => api.dashboard.stats(),
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
}

export function useEvents(params?: {
  keyword?: string;
  date_from?: string;
  date_to?: string;
  venue_id?: number;
  status?: string;
  page?: number;
  page_size?: number;
}) {
  return useQuery({
    queryKey: queryKeys.events(params),
    queryFn: () => api.events.list(params),
  });
}

export function useEvent(id: number) {
  return useQuery({
    queryKey: queryKeys.event(id),
    queryFn: () => api.events.get(id),
    enabled: Number.isFinite(id) && id > 0,
  });
}

export function useCreateEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: EventCreate) => api.events.create(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["events"] });
      qc.invalidateQueries({ queryKey: queryKeys.dashboard });
    },
  });
}

export function useUpdateEvent(id: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: EventUpdate) => api.events.update(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["events"] });
      qc.invalidateQueries({ queryKey: queryKeys.event(id) });
      qc.invalidateQueries({ queryKey: queryKeys.dashboard });
    },
  });
}

export function useCancelEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.events.cancel(id),
    onSuccess: (_, id) => {
      qc.invalidateQueries({ queryKey: ["events"] });
      qc.invalidateQueries({ queryKey: queryKeys.event(id) });
      qc.invalidateQueries({ queryKey: queryKeys.myRegistrations });
      qc.invalidateQueries({ queryKey: queryKeys.dashboard });
    },
  });
}

export function useVenues(params?: { q?: string; page?: number; page_size?: number }) {
  return useQuery({
    queryKey: queryKeys.venues(params),
    queryFn: () => api.venues.list(params),
  });
}

export function useCreateVenue() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: VenueCreate) => api.venues.create(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["venues"] });
    },
  });
}

export function useUpdateVenue() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: VenueUpdate }) =>
      api.venues.update(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["venues"] });
      qc.invalidateQueries({ queryKey: ["events"] });
    },
  });
}

export function useMyRegistrations() {
  return useQuery({
    queryKey: queryKeys.myRegistrations,
    queryFn: () => api.registrations.mine(),
  });
}

export function useEventRegistrations(eventId: number, enabled = true) {
  return useQuery({
    queryKey: queryKeys.eventRegistrations(eventId),
    queryFn: () => api.registrations.listForEvent(eventId),
    enabled: enabled && Number.isFinite(eventId) && eventId > 0,
  });
}

export function useRegisterForEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (eventId: number) => api.registrations.register(eventId),
    onSuccess: (_, eventId) => {
      qc.invalidateQueries({ queryKey: ["events"] });
      qc.invalidateQueries({ queryKey: queryKeys.event(eventId) });
      qc.invalidateQueries({ queryKey: queryKeys.eventRegistrations(eventId) });
      qc.invalidateQueries({ queryKey: queryKeys.myRegistrations });
      qc.invalidateQueries({ queryKey: queryKeys.dashboard });
    },
  });
}

export function useCancelRegistration() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (eventId: number) => api.registrations.cancel(eventId),
    onSuccess: (_, eventId) => {
      qc.invalidateQueries({ queryKey: ["events"] });
      qc.invalidateQueries({ queryKey: queryKeys.event(eventId) });
      qc.invalidateQueries({ queryKey: queryKeys.eventRegistrations(eventId) });
      qc.invalidateQueries({ queryKey: queryKeys.myRegistrations });
      qc.invalidateQueries({ queryKey: queryKeys.dashboard });
    },
  });
}

export function useAdminUsers(params?: { q?: string; page?: number; page_size?: number }) {
  return useQuery({
    queryKey: queryKeys.adminUsers(params),
    queryFn: () => api.admin.listUsers(params),
  });
}

export function useUpdateUserRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, role }: { userId: number; role: Role }) =>
      api.admin.updateUserRole(userId, role),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "users"] });
    },
  });
}

export function useAgentRuns(params?: {
  status?: string;
  user_id?: number;
  date_from?: string;
  date_to?: string;
  tool?: string;
  page?: number;
  page_size?: number;
}) {
  return useQuery({
    queryKey: queryKeys.agentRuns(params),
    queryFn: () => api.admin.listAgentRuns(params),
  });
}

export function useAgentRun(runId: string | null) {
  return useQuery({
    queryKey: queryKeys.agentRun(runId ?? ""),
    queryFn: () => api.admin.getAgentRun(runId!),
    enabled: Boolean(runId),
  });
}
