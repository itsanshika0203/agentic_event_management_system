"use client";

import * as React from "react";
import Link from "next/link";
import { format } from "date-fns";
import { CalendarIcon, ClipboardListIcon, Loader2Icon, MapPinIcon, RefreshCwIcon } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { toUserMessage } from "@/lib/errors";
import {
  useCancelRegistration,
  useEventRegistrations,
  useEvents,
  useMyRegistrations,
} from "@/lib/hooks/use-api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function RegistrationsPage() {
  const { role } = useAuth();
  const { data: myRegs, isLoading, isError, error, refetch } = useMyRegistrations();
  const cancelMutation = useCancelRegistration();

  const { data: eventsPage } = useEvents({ page_size: 50 });
  const eventsList = React.useMemo(() => eventsPage?.items ?? [], [eventsPage]);
  const [selectedEventId, setSelectedEventId] = React.useState<number>(0);
  const effectiveEventId = selectedEventId || eventsList[0]?.id || 0;

  const { data: eventRegs, isLoading: loadingEventRegs } = useEventRegistrations(
    effectiveEventId,
    role === "ADMIN" && effectiveEventId > 0
  );

  const handleCancel = async (eventId: number) => {
    try {
      await cancelMutation.mutateAsync(eventId);
      toast.success("Registration cancelled");
    } catch (err) {
      toast.error(toUserMessage(err));
    }
  };

  const upcoming = (myRegs ?? []).filter(
    (r) => r.status === "REGISTERED" && r.event?.status !== "CANCELLED"
  );
  const pastOrCancelled = (myRegs ?? []).filter(
    (r) => r.status === "CANCELLED" || r.event?.status === "CANCELLED"
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">My Registrations</h1>
        <p className="text-sm text-muted-foreground">
          Manage your upcoming event passes and review past or cancelled bookings.
        </p>
      </div>

      {isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : isError ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <p className="text-sm text-destructive">{toUserMessage(error)}</p>
            <Button variant="outline" onClick={() => refetch()}>
              <RefreshCwIcon className="mr-2 size-4" />
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : !myRegs || myRegs.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <ClipboardListIcon className="size-10 text-muted-foreground" />
            <div className="space-y-1">
              <p className="font-medium">You have no registrations yet</p>
              <p className="text-sm text-muted-foreground">
                Browse upcoming events to reserve your seat.
              </p>
            </div>
            <Button render={<Link href="/events" />} nativeButton={false}>
              Browse events
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Tabs defaultValue="upcoming" className="space-y-4">
          <TabsList>
            <TabsTrigger value="upcoming">Upcoming ({upcoming.length})</TabsTrigger>
            <TabsTrigger value="past">Past / Cancelled ({pastOrCancelled.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="upcoming" className="space-y-3">
            {upcoming.length === 0 ? (
              <Card>
                <CardContent className="py-10 text-center text-sm text-muted-foreground">
                  No upcoming registrations.
                </CardContent>
              </Card>
            ) : (
              upcoming.map((r) => (
                <Card key={r.id}>
                  <CardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/events/${r.event_id}`}
                          className="font-medium hover:underline"
                        >
                          {r.event?.title ?? `Event #${r.event_id}`}
                        </Link>
                        <Badge variant="default">{r.status}</Badge>
                      </div>
                      {r.event && (
                        <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <CalendarIcon className="size-3.5" />
                            {r.event.date} at {r.event.time}
                          </span>
                          <span className="flex items-center gap-1">
                            <MapPinIcon className="size-3.5" />
                            {r.event.venue.name}
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        render={<Link href={`/events/${r.event_id}`} />}
                        nativeButton={false}
                      >
                        View
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={cancelMutation.isPending}
                        onClick={() => handleCancel(r.event_id)}
                      >
                        {cancelMutation.isPending && (
                          <Loader2Icon className="mr-1.5 size-3.5 animate-spin" />
                        )}
                        Cancel
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>

          <TabsContent value="past" className="space-y-3">
            {pastOrCancelled.length === 0 ? (
              <Card>
                <CardContent className="py-10 text-center text-sm text-muted-foreground">
                  No past or cancelled registrations.
                </CardContent>
              </Card>
            ) : (
              pastOrCancelled.map((r) => (
                <Card key={r.id}>
                  <CardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/events/${r.event_id}`}
                          className="font-medium hover:underline"
                        >
                          {r.event?.title ?? `Event #${r.event_id}`}
                        </Link>
                        <Badge variant="secondary">{r.status}</Badge>
                      </div>
                      {r.event && (
                        <p className="text-xs text-muted-foreground">
                          {r.event.date} at {r.event.time} &middot; {r.event.venue.name}
                        </p>
                      )}
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      render={<Link href={`/events/${r.event_id}`} />}
                      nativeButton={false}
                    >
                      Details
                    </Button>
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>
        </Tabs>
      )}

      {role === "ADMIN" && (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">Event Roster (Admin)</CardTitle>
              <CardDescription>Inspect registrations for any scheduled event.</CardDescription>
            </div>
            <select
              aria-label="Select event roster"
              value={effectiveEventId}
              onChange={(e) => setSelectedEventId(Number(e.target.value))}
              className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm"
            >
              {eventsList.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title} ({ev.date})
                </option>
              ))}
            </select>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            {loadingEventRegs ? (
              <div className="p-6">
                <Skeleton className="h-24 w-full" />
              </div>
            ) : !eventRegs || eventRegs.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">No registrations for this event.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Attendee</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Registered at</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {eventRegs.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium">
                        {r.user?.name ?? `User #${r.user_id}`}
                      </TableCell>
                      <TableCell className="text-muted-foreground">{r.user?.email ?? "—"}</TableCell>
                      <TableCell className="tabular-nums">
                        {format(new Date(r.registered_at), "yyyy-MM-dd HH:mm")}
                      </TableCell>
                      <TableCell>
                        <Badge variant={r.status === "REGISTERED" ? "default" : "secondary"}>
                          {r.status}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
