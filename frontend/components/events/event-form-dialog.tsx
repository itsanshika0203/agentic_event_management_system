"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ImagePlusIcon, Loader2Icon, Trash2Icon, UploadIcon } from "lucide-react";
import { toast } from "sonner";
import { ApiError, toUserMessage } from "@/lib/errors";
import { useCreateEvent, useUpdateEvent, useVenues } from "@/lib/hooks/use-api";
import { EventCreateSchema, type EventCreate, type EventOut } from "@/lib/types";
import { Button } from "@/components/ui/button";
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
import { Textarea } from "@/components/ui/textarea";

interface EventFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  event?: EventOut | null;
}

const MAX_POSTER_BYTES = 10 * 1024 * 1024;
const MAX_IMAGE_WIDTH = 1600;

function readAndOptimizePoster(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image"));
    reader.onload = () => {
      const rawDataUrl = reader.result;
      if (typeof rawDataUrl !== "string") {
        reject(new Error("Invalid image data"));
        return;
      }
      // Keep small images untouched; resize/compress larger files for fast storage & rendering
      if (file.size <= 750 * 1024) {
        resolve(rawDataUrl);
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(rawDataUrl);
      img.onload = () => {
        const scale = img.width > MAX_IMAGE_WIDTH ? MAX_IMAGE_WIDTH / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function EventFormDialog({ open, onOpenChange, event }: EventFormDialogProps) {
  const isEdit = Boolean(event);
  const { data: venuesPage } = useVenues({ page_size: 100 });
  const venues = React.useMemo(() => venuesPage?.items ?? [], [venuesPage]);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const createMutation = useCreateEvent();
  const updateMutation = useUpdateEvent(event?.id ?? 0);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    setError,
    formState: { errors },
  } = useForm<EventCreate>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(EventCreateSchema) as any,
    defaultValues: {
      title: event?.title ?? "",
      description: event?.description ?? "",
      date: event?.date ?? "",
      time: event?.time ?? "10:00",
      duration_minutes: event?.duration_minutes ?? 60,
      venue_id: event?.venue_id ?? venues[0]?.id ?? 1,
      capacity: event?.capacity ?? 20,
      poster_url: event?.poster_url ?? null,
    },
  });

  React.useEffect(() => {
    if (open) {
      reset({
        title: event?.title ?? "",
        description: event?.description ?? "",
        date: event?.date ?? "",
        time: event?.time ?? "10:00",
        duration_minutes: event?.duration_minutes ?? 60,
        venue_id: event?.venue_id ?? venues[0]?.id ?? 1,
        capacity: event?.capacity ?? 20,
        poster_url: event?.poster_url ?? null,
      });
    }
  }, [open, event, venues, reset]);

  const selectedVenueId = Number(watch("venue_id"));
  const selectedVenue = venues.find((v) => v.id === selectedVenueId);
  const posterUrl = watch("poster_url");
  const isPending = createMutation.isPending || updateMutation.isPending;

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file");
      return;
    }
    if (file.size > MAX_POSTER_BYTES) {
      toast.error("Poster image must be smaller than 10 MB");
      return;
    }
    try {
      const optimized = await readAndOptimizePoster(file);
      setValue("poster_url", optimized, { shouldDirty: true });
    } catch {
      toast.error("Could not load selected image");
    }
  };

  const onSubmit = async (data: EventCreate) => {
    if (selectedVenue && data.capacity > selectedVenue.capacity) {
      setError("capacity", {
        message: `Capacity cannot exceed ${selectedVenue.name}'s limit (${selectedVenue.capacity})`,
      });
      return;
    }

    const payload: EventCreate = {
      ...data,
      poster_url: data.poster_url ? data.poster_url.trim() : null,
    };

    try {
      if (isEdit && event) {
        await updateMutation.mutateAsync(payload);
        toast.success("Event updated");
      } else {
        await createMutation.mutateAsync(payload);
        toast.success("Event created");
      }
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.fields) {
        for (const [k, msg] of Object.entries(err.fields)) {
          if (k in data) {
            setError(k as keyof EventCreate, { message: msg });
          }
        }
      }
      toast.error(toUserMessage(err));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit event" : "New event"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Update event details. Venue availability and capacity limits are validated."
              : "Schedule a new event. Venue overlap and capacity rules apply automatically."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {/* Poster / Thumbnail */}
          <div className="space-y-2">
            <Label>Poster / Thumbnail</Label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileSelect}
            />
            {posterUrl ? (
              <div className="space-y-2 rounded-lg border p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={posterUrl}
                  alt="Event poster preview"
                  className="aspect-video w-full rounded-md object-cover"
                />
                <div className="flex items-center justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <UploadIcon className="mr-1.5 size-3.5" />
                    Replace
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    onClick={() => setValue("poster_url", null, { shouldDirty: true })}
                  >
                    <Trash2Icon className="mr-1.5 size-3.5" />
                    Remove
                  </Button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed py-6 text-xs text-muted-foreground transition-colors hover:bg-muted/40"
              >
                <ImagePlusIcon className="size-6" />
                <span>Upload poster image (PNG, JPG, WebP up to 10 MB)</span>
              </button>
            )}
            <Input
              placeholder="Or paste an image URL (https://...)"
              value={posterUrl ?? ""}
              onChange={(e) =>
                setValue("poster_url", e.target.value || null, { shouldDirty: true })
              }
              aria-label="Poster image URL"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ev-title">Title</Label>
            <Input id="ev-title" {...register("title")} placeholder="AI Workshop" />
            {errors.title && <p className="text-xs text-destructive">{errors.title.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ev-desc">Description</Label>
            <Textarea
              id="ev-desc"
              rows={3}
              {...register("description")}
              placeholder="What attendees will learn or do..."
            />
            {errors.description && (
              <p className="text-xs text-destructive">{errors.description.message}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="ev-date">Date</Label>
              <Input id="ev-date" type="date" {...register("date")} />
              {errors.date && <p className="text-xs text-destructive">{errors.date.message}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ev-time">Start time (UTC)</Label>
              <Input id="ev-time" type="time" {...register("time")} />
              {errors.time && <p className="text-xs text-destructive">{errors.time.message}</p>}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ev-duration">Duration (minutes)</Label>
            <Input id="ev-duration" type="number" min={1} max={1440} {...register("duration_minutes")} />
            {errors.duration_minutes && <p className="text-xs text-destructive">{errors.duration_minutes.message}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="ev-venue">Venue</Label>
              <select
                id="ev-venue"
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                {...register("venue_id")}
              >
                {venues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} (max {v.capacity})
                  </option>
                ))}
              </select>
              {errors.venue_id && (
                <p className="text-xs text-destructive">{errors.venue_id.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ev-cap">
                Capacity {selectedVenue ? `(max ${selectedVenue.capacity})` : ""}
              </Label>
              <Input id="ev-cap" type="number" min={1} {...register("capacity")} />
              {errors.capacity && (
                <p className="text-xs text-destructive">{errors.capacity.message}</p>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2Icon className="mr-2 size-4 animate-spin" />}
              {isEdit ? "Save changes" : "Create event"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
