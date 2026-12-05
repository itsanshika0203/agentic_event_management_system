"use client";

import * as React from "react";
import { format } from "date-fns";
import { Loader2Icon, RefreshCwIcon } from "lucide-react";
import { toast } from "sonner";
import { RequireRole, useAuth } from "@/lib/auth";
import { toUserMessage } from "@/lib/errors";
import { useAdminUsers, useUpdateUserRole } from "@/lib/hooks/use-api";
import type { Role, UserOut } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

function AdminUsersInner() {
  const { user: currentUser } = useAuth();
  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [pendingChange, setPendingChange] = React.useState<{
    target: UserOut;
    newRole: Role;
  } | null>(null);

  const { data, isLoading, isError, error, refetch } = useAdminUsers({
    q: search || undefined,
    page,
    page_size: 20,
  });

  const updateRoleMutation = useUpdateUserRole();

  const confirmRoleChange = async () => {
    if (!pendingChange) return;
    try {
      await updateRoleMutation.mutateAsync({
        userId: pendingChange.target.id,
        role: pendingChange.newRole,
      });
      toast.success(`Updated ${pendingChange.target.name} to ${pendingChange.newRole}`);
      setPendingChange(null);
    } catch (err) {
      toast.error(toUserMessage(err));
    }
  };

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">User Management</h1>
        <p className="text-sm text-muted-foreground">
          Search users and manage workspace roles.
        </p>
      </div>

      <Input
        placeholder="Search by name or email..."
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          setPage(1);
        }}
        className="max-w-sm"
      />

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
      ) : !data || data.items.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            No users found.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead className="text-right">Change role</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.map((u) => {
                  const isSelf = u.id === currentUser?.id;
                  return (
                    <TableRow key={u.id}>
                      <TableCell className="font-medium">{u.name}</TableCell>
                      <TableCell className="text-muted-foreground">{u.email}</TableCell>
                      <TableCell>
                        <Badge variant={u.role === "ADMIN" ? "default" : "secondary"}>
                          {u.role}
                        </Badge>
                      </TableCell>
                      <TableCell className="tabular-nums text-muted-foreground">
                        {format(new Date(u.created_at), "yyyy-MM-dd")}
                      </TableCell>
                      <TableCell className="text-right">
                        {isSelf ? (
                          <Tooltip>
                            <TooltipTrigger className="inline-block">
                              <select
                                disabled
                                value={u.role}
                                aria-label={`Role for ${u.name}`}
                                className="h-8 rounded-md border bg-muted px-2 text-xs opacity-60"
                              >
                                <option value="ADMIN">ADMIN</option>
                              </select>
                            </TooltipTrigger>
                            <TooltipContent>You cannot demote yourself</TooltipContent>
                          </Tooltip>
                        ) : (
                          <select
                            value={u.role}
                            aria-label={`Role for ${u.name}`}
                            onChange={(e) => {
                              const newRole = e.target.value as Role;
                              if (newRole !== u.role) {
                                setPendingChange({ target: u, newRole });
                              }
                            }}
                            className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                          >
                            <option value="USER">USER</option>
                            <option value="ADMIN">ADMIN</option>
                          </select>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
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

      <Dialog open={Boolean(pendingChange)} onOpenChange={(o) => !o && setPendingChange(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm role change</DialogTitle>
            <DialogDescription>
              Change <strong>{pendingChange?.target.name}</strong> from{" "}
              <strong>{pendingChange?.target.role}</strong> to{" "}
              <strong>{pendingChange?.newRole}</strong>?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPendingChange(null)}>
              Cancel
            </Button>
            <Button disabled={updateRoleMutation.isPending} onClick={confirmRoleChange}>
              {updateRoleMutation.isPending && (
                <Loader2Icon className="mr-2 size-4 animate-spin" />
              )}
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function AdminUsersPage() {
  return (
    <RequireRole role="ADMIN">
      <AdminUsersInner />
    </RequireRole>
  );
}
