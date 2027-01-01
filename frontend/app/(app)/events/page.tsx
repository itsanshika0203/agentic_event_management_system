"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  CalendarIcon,
  LayoutGridIcon,
  ListIcon,
  MapPinIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchXIcon,
  UsersIcon,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { toUserMessage } from "@/lib/errors";
import { useEvents, useVenues } from "@/lib/hooks/use-api";
import type { EventOut } from "@/lib/types";
import { EventCover } from "@/components/events/event-cover";
import { EventFormDialog } from "@/components/events/event-form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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

function statusBadgeVariant(status: EventOut["status"]) {
  if (status === "CANCELLED") return "destructive" as const;
  if (status === "COMPLETED") return "secondary" as const;
  return "default" as const;
}

function EventsListInner() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { role } = useAuth();

  const [viewMode, setViewMode] = React.useState<"grid" | "table">("grid");
  const [createOpen, setCreateOpen] = React.useState(false);

  const keywordParam = searchParams.get("keyword") ?? "";
  const dateFrom = searchParams.get("date_from") ?? "";
  const dateTo = searchParams.get("date_to") ?? "";
  const venueIdParam = searchParams.get("venue_id") ?? "";
  const statusParam = searchParams.get("status") ?? "";
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);

  const [keywordInput, setKeywordInput] = React.useState(keywordParam);

  const updateParams = React.useCallback(
    (updates: Record<string, string | undefined>) => {
      const sp = new URLSearchParams(searchParams.toString());
      for (const [k, v] of Object.entries(updates)) {
        if (v) sp.set(k, v);
        else sp.delete(k);
      }
      if (!("page" in updates)) {
        sp.delete("page");
      }
      const qs = sp.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  React.useEffect(() => {
    const t = setTimeout(() => {
      if (keywordInput !== keywordParam) {
        updateParams({ keyword: keywordInput.trim() || undefined });
      }
    }, 300);
    return () => clearTimeout(t);
  }, [keywordInput, keywordParam, updateParams]);

  const { data: venuesPage } = useVenues({ page_size: 100 });
  const venues = venuesPage?.items ?? [];

  const { data, isLoading, isError, error, refetch } = useEvents({
    keyword: keywordParam || undefined,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
    venue_id: venueIdParam ? Number(venueIdParam) : undefined,
    status: statusParam || undefined,
    page,
    page_size: 9,
  });

  const hasFilters = Boolean(keywordParam || dateFrom || dateTo || venueIdParam || statusParam);
  const clearFilters = () => {
    setKeywordInput("");
    router.replace(pathname, { scroll: false });
  };

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Events</h1>
          <p className="text-sm text-muted-foreground">
            Browse upcoming sessions, check remaining capacity, and manage registrations.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-md border p-0.5">
            <Button
              size="icon-sm"
              variant={viewMode === "grid" ? "secondary" : "ghost"}
              aria-label="Grid view"
              onClick={() => setViewMode("grid")}
            >
              <LayoutGridIcon className="size-4" />
            </Button>
            <Button
              size="icon-sm"
              variant={viewMode === "table" ? "secondary" : "ghost"}
              aria-label="Table view"
              onClick={() => setViewMode("table")}
            >
              <ListIcon className="size-4" />
            </Button>
          </div>

          {role === "ADMIN" && (
            <Button onClick={() => setCreateOpen(true)} data-testid="new-event-btn">
              <PlusIcon className="mr-1.5 size-4" />
              New event
            </Button>
          )}
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="grid grid-cols-1 gap-3 pt-4 sm:grid-cols-2 lg:grid-cols-6">
          <Input
            placeholder="Search events..."
            value={keywordInput}
            onChange={(e) => setKeywordInput(e.target.value)}
            aria-label="Search events"
            className="lg:col-span-2"
          />
          <Input
            type="date"
            value={dateFrom}
            onChange={(e) => updateParams({ date_from: e.target.value || undefined })}
            aria-label="From date"
          />
          <Input
            type="date"
            value={dateTo}
            onChange={(e) => updateParams({ date_to: e.target.value || undefined })}
            aria-label="To date"
          />
          <select
            aria-label="Filter by venue"
            value={venueIdParam}
            onChange={(e) => updateParams({ venue_id: e.target.value || undefined })}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
          >
            <option value="">All venues</option>
            {venues.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <select
              aria-label="Filter by status"
              value={statusParam}
              onChange={(e) => updateParams({ status: e.target.value || undefined })}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
            >
              <option value="">All statuses</option>
              <option value="SCHEDULED">Scheduled</option>
              <option value="CANCELLED">Cancelled</option>
              <option value="COMPLETED">Completed</option>
            </select>
            {hasFilters && (
              <Button variant="outline" size="sm" onClick={clearFilters}>
                Clear
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* States */}
      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-56 w-full" />
          ))}
        </div>
      ) : isError ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
            <p className="text-sm text-destructive">{toUserMessage(error)}</p>
            <Button variant="outline" onClick={() => refetch()}>
              <RefreshCwIcon className="mr-2 size-4" />
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : !data || data.items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-3 py-14 text-center">
            <SearchXIcon className="size-10 text-muted-foreground" />
            <div className="space-y-1">
              <p className="font-medium">No events match your filters</p>
              <p className="text-sm text-muted-foreground">
                Try adjusting your search or date range.
              </p>
            </div>
            {hasFilters && (
              <Button variant="outline" onClick={clearFilters}>
                Clear filters
              </Button>
            )}
          </CardContent>
        </Card>
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {data.items.map((ev) => {
            const pct = Math.min(100, Math.round((ev.registered_count / ev.capacity) * 100));
            return (
              <Card
                key={ev.id}
                className="flex flex-col justify-between overflow-hidden pt-0"
                data-testid={`event-card-${ev.id}`}
              >
                <Link href={`/events/${ev.id}`} className="block aspect-video w-full overflow-hidden">
                  <EventCover
                    title={ev.title}
                    posterUrl={ev.poster_url}
                    className="h-full w-full"
                    imageClassName="transition-transform duration-300 hover:scale-105"
                  />
                </Link>
                <CardHeader className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <Badge variant={statusBadgeVariant(ev.status)}>{ev.status}</Badge>
                    {ev.my_registration_status === "REGISTERED" && (
                      <Badge variant="secondary">You are registered</Badge>
                    )}
                  </div>
                  <CardTitle className="line-clamp-1 text-lg">
                    <Link href={`/events/${ev.id}`} className="hover:underline">
                      {ev.title}
                    </Link>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <p className="line-clamp-2 text-muted-foreground">{ev.description}</p>
                  <div className="space-y-1.5 text-xs text-muted-foreground">
                    <div className="flex items-center gap-2">
                      <CalendarIcon className="size-3.5" />
                      <span>
                        {ev.date} at {ev.time}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <MapPinIcon className="size-3.5" />
                      <span>{ev.venue.name}</span>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="flex items-center gap-1.5">
                        <UsersIcon className="size-3.5" />
                        {ev.spots_left} spots left
                      </span>
                      <span className="tabular-nums">
                        {ev.registered_count}/{ev.capacity}
                      </span>
                    </div>
                    <Progress value={pct} className="h-1.5" />
                  </div>
                </CardContent>
                <CardFooter>
                  <Button
                    variant="outline"
                    className="w-full"
                    render={<Link href={`/events/${ev.id}`} />}
                    nativeButton={false}
                  >
                    View details
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>Date &amp; Time</TableHead>
                  <TableHead>Venue</TableHead>
                  <TableHead>Spots</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.map((ev) => (
                  <TableRow key={ev.id}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-3">
                        <EventCover
                          title={ev.title}
                          posterUrl={ev.poster_url}
                          className="size-10 shrink-0 rounded-md"
                          iconClassName="size-5"
                        />
                        <div>
                          <Link href={`/events/${ev.id}`} className="hover:underline">
                            {ev.title}
                          </Link>
                          {ev.my_registration_status === "REGISTERED" && (
                            <Badge variant="secondary" className="ml-2">
                              Registered
                            </Badge>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {ev.date} {ev.time}
                    </TableCell>
                    <TableCell>{ev.venue.name}</TableCell>
                    <TableCell className="tabular-nums">
                      {ev.spots_left} / {ev.capacity}
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusBadgeVariant(ev.status)}>{ev.status}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        render={<Link href={`/events/${ev.id}`} />}
                        nativeButton={false}
                      >
                        Open
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Pagination */}
      {data && totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-xs text-muted-foreground">
            Page {data.page} of {totalPages} ({data.total} total)
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => updateParams({ page: String(page - 1) })}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => updateParams({ page: String(page + 1) })}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {role === "ADMIN" && (
        <EventFormDialog open={createOpen} onOpenChange={setCreateOpen} />
      )}
    </div>
  );
}

export default function EventsPage() {
  return (
    <React.Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <EventsListInner />
    </React.Suspense>
  );
}
