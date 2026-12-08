"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  CheckCircle2Icon,
  EditIcon,
  Loader2Icon,
  MapPinIcon,
  PlusIcon,
  RefreshCwIcon,
  UsersIcon,
  XCircleIcon,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { toUserMessage } from "@/lib/errors";
import { useCreateVenue, useUpdateVenue, useVenues } from "@/lib/hooks/use-api";
import {
  VenueCreateSchema,
  type VenueAvailabilityOut,
  type VenueCreate,
  type VenueOut,
} from "@/lib/types";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";

function VenueFormDialog({
  open,
  onOpenChange,
  venue,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  venue?: VenueOut | null;
}) {
  const isEdit = Boolean(venue);
  const createMutation = useCreateVenue();
  const updateMutation = useUpdateVenue();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<VenueCreate>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(VenueCreateSchema) as any,
    defaultValues: {
      name: venue?.name ?? "",
      capacity: venue?.capacity ?? 30,
      location: venue?.location ?? "",
    },
  });

  React.useEffect(() => {
    if (open) {
      reset({
        name: venue?.name ?? "",
        capacity: venue?.capacity ?? 30,
        location: venue?.location ?? "",
      });
    }
  }, [open, venue, reset]);

  const isPending = createMutation.isPending || updateMutation.isPending;

  const onSubmit = async (data: VenueCreate) => {
    try {
      if (isEdit && venue) {
        await updateMutation.mutateAsync({ id: venue.id, data });
        toast.success("Venue updated");
      } else {
        await createMutation.mutateAsync(data);
        toast.success("Venue created");
      }
      onOpenChange(false);
    } catch (err) {
      toast.error(toUserMessage(err));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit venue" : "New venue"}</DialogTitle>
          <DialogDescription>Manage physical rooms and maximum capacity.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="v-name">Name</Label>
            <Input id="v-name" {...register("name")} placeholder="Innovation Lab" />
            {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="v-cap">Capacity</Label>
            <Input id="v-cap" type="number" min={1} {...register("capacity")} />
            {errors.capacity && (
              <p className="text-xs text-destructive">{errors.capacity.message}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="v-loc">Location</Label>
            <Input id="v-loc" {...register("location")} placeholder="Building B - Floor 2" />
            {errors.location && (
              <p className="text-xs text-destructive">{errors.location.message}</p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2Icon className="mr-2 size-4 animate-spin" />}
              {isEdit ? "Save" : "Create"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function VenuesPage() {
  const { role } = useAuth();
  const [search, setSearch] = React.useState("");
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingVenue, setEditingVenue] = React.useState<VenueOut | null>(null);

  const [checkVenueId, setCheckVenueId] = React.useState<number>(0);
  const [checkStart, setCheckStart] = React.useState("");
  const [checkEnd, setCheckEnd] = React.useState("");
  const [checking, setChecking] = React.useState(false);
  const [availResult, setAvailResult] = React.useState<VenueAvailabilityOut | null>(null);

  const { data, isLoading, isError, error, refetch } = useVenues({
    q: search || undefined,
    page_size: 50,
  });
  const venues = data?.items ?? [];
  const effectiveCheckVenueId = checkVenueId || venues[0]?.id || 0;

  const handleCheckAvailability = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveCheckVenueId || !checkStart || !checkEnd) {
      toast.error("Select a venue, start, and end datetime");
      return;
    }
    setChecking(true);
    try {
      const res = await api.venues.availability(effectiveCheckVenueId, checkStart, checkEnd);
      setAvailResult(res);
    } catch (err) {
      toast.error(toUserMessage(err));
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Venues</h1>
          <p className="text-sm text-muted-foreground">
            Explore campus spaces, capacity limits, and room availability.
          </p>
        </div>
        {role === "ADMIN" && (
          <Button
            onClick={() => {
              setEditingVenue(null);
              setDialogOpen(true);
            }}
          >
            <PlusIcon className="mr-1.5 size-4" />
            New venue
          </Button>
        )}
      </div>

      <Input
        placeholder="Search venues by name or location..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="max-w-sm"
      />

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-36 w-full" />
          ))}
        </div>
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
      ) : venues.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            No venues found.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {venues.map((v) => (
            <Card key={v.id}>
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="text-base">{v.name}</CardTitle>
                  {role === "ADMIN" && (
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Edit ${v.name}`}
                      onClick={() => {
                        setEditingVenue(v);
                        setDialogOpen(true);
                      }}
                    >
                      <EditIcon className="size-3.5" />
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-1.5 text-sm text-muted-foreground">
                <div className="flex items-center gap-2">
                  <MapPinIcon className="size-3.5" />
                  <span>{v.location}</span>
                </div>
                <div className="flex items-center gap-2">
                  <UsersIcon className="size-3.5" />
                  <span className="tabular-nums">Capacity: {v.capacity}</span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {role === "ADMIN" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Check venue availability (UTC)</CardTitle>
            <CardDescription>
              Verify whether a venue is free for a given time window (2-hour event slots).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              onSubmit={handleCheckAvailability}
              className="grid grid-cols-1 gap-3 md:grid-cols-4"
            >
              <select
                aria-label="Select venue"
                value={effectiveCheckVenueId}
                onChange={(e) => setCheckVenueId(Number(e.target.value))}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                {venues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
              <Input
                type="datetime-local"
                aria-label="Start datetime"
                value={checkStart}
                onChange={(e) => setCheckStart(e.target.value)}
              />
              <Input
                type="datetime-local"
                aria-label="End datetime"
                value={checkEnd}
                onChange={(e) => setCheckEnd(e.target.value)}
              />
              <Button type="submit" disabled={checking}>
                {checking && <Loader2Icon className="mr-2 size-4 animate-spin" />}
                Check availability
              </Button>
            </form>

            {availResult && (
              <div className="rounded-lg border p-4">
                <div className="flex items-center gap-2 font-medium">
                  {availResult.available ? (
                    <>
                      <CheckCircle2Icon className="size-4 text-emerald-600" />
                      <span>Venue is available</span>
                    </>
                  ) : (
                    <>
                      <XCircleIcon className="size-4 text-destructive" />
                      <span>Conflict detected ({availResult.conflicts.length} event(s))</span>
                    </>
                  )}
                </div>
                {availResult.conflicts.length > 0 && (
                  <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                    {availResult.conflicts.map((c) => (
                      <li key={c.id} className="flex items-center gap-2">
                        <Badge variant="outline">{c.date} {c.time}</Badge>
                        <span>{c.title}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {role === "ADMIN" && (
        <VenueFormDialog open={dialogOpen} onOpenChange={setDialogOpen} venue={editingVenue} />
      )}
    </div>
  );
}
