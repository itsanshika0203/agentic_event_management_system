"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { format } from "date-fns";
import {
  ArrowLeftIcon,
  CalendarIcon,
  EditIcon,
  Loader2Icon,
  MapPinIcon,
  RefreshCwIcon,
  Trash2Icon,
  UsersIcon,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { ApiError, toUserMessage } from "@/lib/errors";
import {
  useCancelEvent,
  useCancelRegistration,
  useEvent,
  useEventRegistrations,
  useRegisterForEvent,
} from "@/lib/hooks/use-api";
import { EventFormDialog } from "@/components/events/event-form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default function EventDetailPage() {
  const params = useParams<{ id: string }>();
  const eventId = Number(params.id);
  const { role } = useAuth();

  const [editOpen, setEditOpen] = React.useState(false);
  const [cancelRegOpen, setCancelRegOpen] = React.useState(false);
  const [cancelEventOpen, setCancelEventOpen] = React.useState(false);

  const { data: ev, isLoading, isError, error, refetch } = useEvent(eventId);
  const { data: registrations } = useEventRegistrations(eventId, role === "ADMIN" && Boolean(ev));

  const registerMutation = useRegisterForEvent();
  const cancelRegMutation = useCancelRegistration();
  const cancelEventMutation = useCancelEvent();

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (isError) {
    const isNotFound = error instanceof ApiError && error.status === 404;
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center gap-3 py-14 text-center">
          <p className="text-base font-medium">
            {isNotFound ? "Event not found" : toUserMessage(error)}
          </p>
          <div className="flex gap-2">
            <Button variant="outline" render={<Link href="/events" />} nativeButton={false}>
              Back to events
            </Button>
            {!isNotFound && (
              <Button onClick={() => refetch()}>
                <RefreshCwIcon className="mr-2 size-4" />
                Retry
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!ev) return null;

  const isRegistered = ev.my_registration_status === "REGISTERED";
  const isFull = ev.spots_left <= 0;
  const isCancelled = ev.status === "CANCELLED";
  const pct = Math.min(100, Math.round((ev.registered_count / ev.capacity) * 100));

  let registerDisabledReason: string | null = null;
  if (isCancelled) registerDisabledReason = "This event has been cancelled";
  else if (isRegistered) registerDisabledReason = "You are already registered";
  else if (isFull) registerDisabledReason = "This event is full";

  const handleRegister = async () => {
    try {
      await registerMutation.mutateAsync(ev.id);
      toast.success(`Registered for ${ev.title}`);
    } catch (err) {
      toast.error(toUserMessage(err));
    }
  };

  const handleCancelRegistration = async () => {
    try {
      await cancelRegMutation.mutateAsync(ev.id);
      toast.success("Registration cancelled");
      setCancelRegOpen(false);
    } catch (err) {
      toast.error(toUserMessage(err));
    }
  };

  const handleCancelEvent = async () => {
    try {
      await cancelEventMutation.mutateAsync(ev.id);
      toast.success("Event cancelled");
      setCancelEventOpen(false);
    } catch (err) {
      toast.error(toUserMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <Button variant="ghost" size="sm" render={<Link href="/events" />} nativeButton={false}>
          <ArrowLeftIcon className="mr-1.5 size-4" />
          Back to events
        </Button>

        {role === "ADMIN" && (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={isCancelled}
              onClick={() => setEditOpen(true)}
            >
              <EditIcon className="mr-1.5 size-4" />
              Edit
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={isCancelled}
              onClick={() => setCancelEventOpen(true)}
            >
              <Trash2Icon className="mr-1.5 size-4" />
              Cancel event
            </Button>
          </div>
        )}
      </div>

      <Card className="overflow-hidden pt-0">
        {ev.poster_url && (
          <div className="h-56 w-full overflow-hidden border-b bg-muted sm:h-72">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={ev.poster_url}
              alt={ev.title}
              className="h-full w-full object-cover"
            />
          </div>
        )}
        <CardHeader className="space-y-2 pt-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={isCancelled ? "destructive" : "default"}>{ev.status}</Badge>
            {isRegistered && <Badge variant="secondary">You are registered</Badge>}
          </div>
          <CardTitle className="text-2xl">{ev.title}</CardTitle>
          <CardDescription>{ev.description}</CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 gap-4 rounded-lg border p-4 sm:grid-cols-3">
            <div className="flex items-start gap-2.5">
              <CalendarIcon className="mt-0.5 size-4 text-muted-foreground" />
              <div>
                <p className="text-xs text-muted-foreground">Date &amp; Time</p>
                <p className="font-medium">
                  {ev.date} at {ev.time}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <MapPinIcon className="mt-0.5 size-4 text-muted-foreground" />
              <div>
                <p className="text-xs text-muted-foreground">Venue</p>
                <p className="font-medium">{ev.venue.name}</p>
                <p className="text-xs text-muted-foreground">{ev.venue.location}</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <UsersIcon className="mt-0.5 size-4 text-muted-foreground" />
              <div className="w-full">
                <p className="text-xs text-muted-foreground">Capacity</p>
                <p className="font-medium tabular-nums">
                  {ev.spots_left} spots left ({ev.registered_count}/{ev.capacity})
                </p>
                <Progress value={pct} className="mt-1.5 h-1.5" />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {!isRegistered ? (
              <div className="flex items-center gap-3">
                <Button
                  data-testid="register-event-btn"
                  disabled={Boolean(registerDisabledReason) || registerMutation.isPending}
                  onClick={handleRegister}
                >
                  {registerMutation.isPending && (
                    <Loader2Icon className="mr-2 size-4 animate-spin" />
                  )}
                  Register
                </Button>
                {registerDisabledReason && (
                  <span className="text-xs text-muted-foreground">{registerDisabledReason}</span>
                )}
              </div>
            ) : (
              <Button
                variant="outline"
                data-testid="cancel-registration-btn"
                disabled={cancelRegMutation.isPending}
                onClick={() => setCancelRegOpen(true)}
              >
                Cancel registration
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {role === "ADMIN" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Registrations</CardTitle>
            <CardDescription>Attendees for this event.</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            {!registrations || registrations.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">No registrations yet.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Registered at</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {registrations.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium">{r.user?.name ?? `User #${r.user_id}`}</TableCell>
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

      {/* Confirm cancel registration */}
      <Dialog open={cancelRegOpen} onOpenChange={setCancelRegOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel registration?</DialogTitle>
            <DialogDescription>
              Your seat for <strong>{ev.title}</strong> will be released immediately.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelRegOpen(false)}>
              Keep seat
            </Button>
            <Button
              variant="destructive"
              disabled={cancelRegMutation.isPending}
              onClick={handleCancelRegistration}
            >
              {cancelRegMutation.isPending && (
                <Loader2Icon className="mr-2 size-4 animate-spin" />
              )}
              Confirm cancellation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm cancel event (Admin) */}
      {role === "ADMIN" && (
        <>
          <Dialog open={cancelEventOpen} onOpenChange={setCancelEventOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Cancel event?</DialogTitle>
                <DialogDescription>
                  Cancelling <strong>{ev.title}</strong> will set its status to CANCELLED and
                  automatically cancel all active attendee registrations.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={() => setCancelEventOpen(false)}>
                  Keep event
                </Button>
                <Button
                  variant="destructive"
                  disabled={cancelEventMutation.isPending}
                  onClick={handleCancelEvent}
                >
                  {cancelEventMutation.isPending && (
                    <Loader2Icon className="mr-2 size-4 animate-spin" />
                  )}
                  Cancel event
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <EventFormDialog open={editOpen} onOpenChange={setEditOpen} event={ev} />
        </>
      )}
    </div>
  );
}
