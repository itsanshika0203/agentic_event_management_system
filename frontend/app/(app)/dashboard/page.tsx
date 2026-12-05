"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import {
  ActivityIcon,
  ArrowRightIcon,
  BotIcon,
  CalendarDaysIcon,
  ClipboardCheckIcon,
  RefreshCwIcon,
  TicketIcon,
} from "lucide-react";
import { Area, AreaChart, CartesianGrid, XAxis } from "recharts";
import { useAuth } from "@/lib/auth";
import { toUserMessage } from "@/lib/errors";
import { useDashboardStats } from "@/lib/hooks/use-api";
import { DashboardCard } from "@/components/dashboard-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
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

const chartConfig = {
  count: {
    label: "Registrations",
    color: "var(--chart-2)",
  },
} satisfies ChartConfig;

export default function DashboardPage() {
  const router = useRouter();
  const { role } = useAuth();
  const { data, isLoading, isError, error, refetch } = useDashboardStats();

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 gap-px bg-border p-px md:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="bg-background p-6">
            <Skeleton className="h-24 w-full" />
          </div>
        ))}
        <div className="bg-background p-6 md:col-span-2 lg:col-span-3">
          <Skeleton className="h-72 w-full" />
        </div>
        <div className="bg-background p-6">
          <Skeleton className="h-72 w-full" />
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-lg border py-16 text-center">
        <p className="text-sm text-destructive">{toUserMessage(error)}</p>
        <Button variant="outline" onClick={() => refetch()}>
          <RefreshCwIcon className="mr-2 size-4" />
          Retry
        </Button>
      </div>
    );
  }

  const kpis = [
    {
      label: "Total registrations",
      value: String(data.total_registrations),
      sub: "Across all active events",
      icon: TicketIcon,
    },
    {
      label: "Upcoming events",
      value: String(data.upcoming_events),
      sub: `${data.total_events} total in catalog`,
      icon: CalendarDaysIcon,
    },
    {
      label: "My registrations",
      value: String(data.my_registrations),
      sub: "Your active passes",
      icon: ClipboardCheckIcon,
    },
    {
      label: "Capacity utilization",
      value: `${data.capacity_utilization_pct}%`,
      sub: "Scheduled event seats filled",
      icon: ActivityIcon,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-px bg-border p-px md:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <DashboardCard key={kpi.label}>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-xs font-normal tracking-wide text-muted-foreground">
                  {kpi.label}
                </CardTitle>
                <Icon className="size-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tabular-nums">{kpi.value}</p>
              </CardContent>
              <CardFooter className="bg-background text-xs text-muted-foreground">
                {kpi.sub}
              </CardFooter>
            </DashboardCard>
          );
        })}

        {/* Registrations per day (last 30 days) */}
        <DashboardCard className="gap-0 md:col-span-2 lg:col-span-3">
          <CardHeader>
            <CardTitle>Registrations per day</CardTitle>
            <CardDescription>Daily attendee bookings over the last 30 days.</CardDescription>
          </CardHeader>
          <CardContent>
            {data.registrations_by_day.length === 0 ? (
              <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
                No registration trend data yet.
              </div>
            ) : (
              <ChartContainer className="aspect-auto h-64 w-full" config={chartConfig}>
                <AreaChart data={data.registrations_by_day}>
                  <defs>
                    <linearGradient id="fillCount" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--color-count)" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="var(--color-count)" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" />
                  <XAxis
                    dataKey="date"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                    minTickGap={24}
                    tickFormatter={(v) => String(v).slice(5)}
                  />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Area
                    dataKey="count"
                    type="monotone"
                    fill="url(#fillCount)"
                    stroke="var(--color-count)"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ChartContainer>
            )}
          </CardContent>
        </DashboardCard>

        {/* Venue / capacity health */}
        <DashboardCard className="gap-0">
          <CardHeader className="border-b">
            <CardTitle className="text-base">Venue capacity health</CardTitle>
            <CardDescription>Current utilization by venue.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pt-4">
            {!data.venue_health || data.venue_health.length === 0 ? (
              <p className="text-sm text-muted-foreground">No venue utilization data.</p>
            ) : (
              data.venue_health.map((v) => (
                <div key={v.venue_id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="truncate font-medium">{v.venue_name}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {v.utilization_pct}% ({v.booked_events} events)
                    </span>
                  </div>
                  <Progress value={v.utilization_pct} className="h-1.5" />
                </div>
              ))
            )}
          </CardContent>
        </DashboardCard>

        {/* Upcoming events table */}
        <DashboardCard className="relative gap-0 md:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between border-b">
            <div>
              <CardTitle className="text-base">Upcoming events</CardTitle>
              <CardDescription>Click any row to inspect or register.</CardDescription>
            </div>
            <Button
              size="sm"
              variant="ghost"
              render={<Link href="/events" />}
              nativeButton={false}
            >
              View all
              <ArrowRightIcon className="ml-1 size-3.5" />
            </Button>
          </CardHeader>
          <CardContent className="overflow-x-auto px-0">
            {data.upcoming.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">No upcoming events scheduled.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="ps-6">Event</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Venue</TableHead>
                    <TableHead className="pe-6 text-right">Spots left</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.upcoming.map((ev) => (
                    <TableRow
                      key={ev.id}
                      className="cursor-pointer hover:bg-muted/50"
                      onClick={() => router.push(`/events/${ev.id}`)}
                    >
                      <TableCell className="max-w-44 truncate ps-6 font-medium">
                        {ev.title}
                      </TableCell>
                      <TableCell className="tabular-nums text-muted-foreground">
                        {ev.date} {ev.time}
                      </TableCell>
                      <TableCell className="text-muted-foreground">{ev.venue.name}</TableCell>
                      <TableCell className="pe-6 text-right tabular-nums">
                        <Badge variant={ev.spots_left === 0 ? "destructive" : "secondary"}>
                          {ev.spots_left} / {ev.capacity}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </DashboardCard>

        {/* Recent activity */}
        <DashboardCard className="gap-0 md:col-span-2 lg:col-span-2">
          <CardHeader className="border-b">
            <CardTitle className="text-base">Recent activity</CardTitle>
            <CardDescription>Latest registrations, events, and agent runs.</CardDescription>
          </CardHeader>
          <CardContent className="px-0">
            {data.recent_activity.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">No recent activity.</p>
            ) : (
              <ul className="divide-y divide-border">
                {data.recent_activity.map((item, idx) => (
                  <li key={idx} className="flex items-center justify-between gap-3 px-6 py-3.5">
                    <p className="line-clamp-1 text-sm">{item.text}</p>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {formatDistanceToNow(new Date(item.at), { addSuffix: true })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </DashboardCard>
      </div>

      {role === "ADMIN" && data.agent_summary && (
        <div className="rounded-lg border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-md border bg-muted">
                <BotIcon className="size-5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold">Agent Activity Summary (Admin)</h2>
                <p className="text-xs text-muted-foreground">
                  {data.agent_summary.runs_today} runs today &middot;{" "}
                  {data.agent_summary.error_rate_pct}% error rate &middot;{" "}
                  {data.agent_summary.avg_latency_ms} ms avg latency
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              render={<Link href="/admin/agent-activity" />}
              nativeButton={false}
            >
              Inspect agent runs
              <ArrowRightIcon className="ml-1.5 size-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
