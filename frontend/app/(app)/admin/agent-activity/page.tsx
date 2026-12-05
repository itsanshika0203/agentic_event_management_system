"use client";

import * as React from "react";
import { format } from "date-fns";
import { CheckCircle2Icon, CopyIcon, RefreshCwIcon, XCircleIcon } from "lucide-react";
import { toast } from "sonner";
import { RequireRole } from "@/lib/auth";
import { toUserMessage } from "@/lib/errors";
import { useAgentRun, useAgentRuns } from "@/lib/hooks/use-api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Math.round(sorted[idx]);
}

function AgentActivityInner() {
  const [statusFilter, setStatusFilter] = React.useState("");
  const [toolFilter, setToolFilter] = React.useState("");
  const [dateFrom, setDateFrom] = React.useState("");
  const [dateTo, setDateTo] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [selectedRunId, setSelectedRunId] = React.useState<string | null>(null);

  const { data, isLoading, isError, error, refetch } = useAgentRuns({
    status: statusFilter || undefined,
    tool: toolFilter || undefined,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
    page,
    page_size: 20,
  });

  const { data: runDetail, isLoading: loadingDetail } = useAgentRun(selectedRunId);

  const items = data?.items ?? [];
  const latencies = items.map((r) => r.latency_ms);
  const errorCount = items.filter((r) => r.status.toUpperCase() === "ERROR").length;
  const errorRate = items.length > 0 ? Math.round((errorCount / items.length) * 100) : 0;
  const p50 = percentile(latencies, 50);
  const p95 = percentile(latencies, 95);
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Agent Activity</h1>
        <p className="text-sm text-muted-foreground">
          Inspect LangGraph agent runs, tool calls, latency, and errors.
        </p>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground">Runs (current view)</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{data?.total ?? 0}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground">Error rate</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{errorRate}%</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground">p50 latency</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{p50} ms</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground">p95 latency</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{p95} ms</p>
          </CardContent>
        </Card>
      </div>

      {/* Filter bar */}
      <Card>
        <CardContent className="grid grid-cols-1 gap-3 pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
          >
            <option value="">All statuses</option>
            <option value="ok">OK</option>
            <option value="error">ERROR</option>
          </select>

          <Input
            placeholder="Filter by tool name..."
            value={toolFilter}
            onChange={(e) => {
              setToolFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by tool"
          />

          <Input
            type="date"
            aria-label="From date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
          />

          <Input
            type="date"
            aria-label="To date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
          />
        </CardContent>
      </Card>

      {isLoading ? (
        <Skeleton className="h-72 w-full" />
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
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            No agent runs match these filters.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Time</TableHead>
                  <TableHead>User</TableHead>
                  <TableHead>Request</TableHead>
                  <TableHead>Intent</TableHead>
                  <TableHead>Tools</TableHead>
                  <TableHead>Latency</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((run) => (
                  <TableRow
                    key={run.run_id}
                    className="cursor-pointer hover:bg-muted/50"
                    onClick={() => setSelectedRunId(run.run_id)}
                  >
                    <TableCell className="whitespace-nowrap tabular-nums text-xs text-muted-foreground">
                      {format(new Date(run.created_at), "MM-dd HH:mm")}
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-medium">{run.user_name}</TableCell>
                    <TableCell className="max-w-64 truncate">{run.request}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {run.intent ?? "—"}
                    </TableCell>
                    <TableCell className="tabular-nums">{run.tool_count}</TableCell>
                    <TableCell className="tabular-nums">{run.latency_ms} ms</TableCell>
                    <TableCell>
                      <Badge
                        variant={run.status.toUpperCase() === "ERROR" ? "destructive" : "default"}
                      >
                        {run.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {data && totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-xs text-muted-foreground">
            Page {data.page} of {totalPages}
          </p>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      <Sheet open={Boolean(selectedRunId)} onOpenChange={(o) => !o && setSelectedRunId(null)}>
        <SheetContent className="w-full sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>Agent Run Detail</SheetTitle>
            <SheetDescription className="font-mono text-xs">{selectedRunId}</SheetDescription>
          </SheetHeader>

          <ScrollArea className="mt-4 h-[calc(100vh-8rem)] pr-3">
            {loadingDetail || !runDetail ? (
              <Skeleton className="h-64 w-full" />
            ) : (
              <div className="space-y-4 text-sm">
                <div className="space-y-1 rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">Request</p>
                  <p className="font-medium">{runDetail.request}</p>
                </div>

                {runDetail.error && (
                  <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-destructive">
                    <p className="text-xs font-semibold">Error</p>
                    <p>{runDetail.error}</p>
                  </div>
                )}

                {runDetail.final_response && (
                  <div className="space-y-1 rounded-md border p-3">
                    <p className="text-xs text-muted-foreground">Final response</p>
                    <p>{runDetail.final_response}</p>
                  </div>
                )}

                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Tool call timeline ({runDetail.tool_calls.length})
                  </p>
                  {runDetail.tool_calls.map((tc, i) => (
                    <div key={i} className="space-y-2 rounded-md border p-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 font-mono font-medium">
                          {tc.status === "ok" ? (
                            <CheckCircle2Icon className="size-3.5 text-emerald-600" />
                          ) : (
                            <XCircleIcon className="size-3.5 text-destructive" />
                          )}
                          {tc.tool}
                        </span>
                        <span className="tabular-nums text-muted-foreground">
                          {tc.latency_ms} ms
                        </span>
                      </div>

                      <div>
                        <div className="mb-1 flex items-center justify-between">
                          <span className="text-muted-foreground">Input</span>
                          <button
                            type="button"
                            className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                            onClick={() => {
                              navigator.clipboard.writeText(JSON.stringify(tc.input, null, 2));
                              toast.success("Copied input JSON");
                            }}
                          >
                            <CopyIcon className="size-3" /> Copy
                          </button>
                        </div>
                        <pre className="overflow-x-auto rounded bg-muted p-2">
                          {JSON.stringify(tc.input, null, 2)}
                        </pre>
                      </div>

                      <div>
                        <div className="mb-1 flex items-center justify-between">
                          <span className="text-muted-foreground">Output</span>
                          <button
                            type="button"
                            className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                            onClick={() => {
                              navigator.clipboard.writeText(JSON.stringify(tc.output, null, 2));
                              toast.success("Copied output JSON");
                            }}
                          >
                            <CopyIcon className="size-3" /> Copy
                          </button>
                        </div>
                        <pre className="overflow-x-auto rounded bg-muted p-2">
                          {typeof tc.output === "string"
                            ? tc.output
                            : JSON.stringify(tc.output, null, 2)}
                        </pre>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </ScrollArea>
        </SheetContent>
      </Sheet>
    </div>
  );
}

export default function AdminAgentActivityPage() {
  return (
    <RequireRole role="ADMIN">
      <AgentActivityInner />
    </RequireRole>
  );
}
