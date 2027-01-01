"use client";

import * as React from "react";
import {
  BriefcaseIcon,
  CalendarIcon,
  CloudIcon,
  CodeIcon,
  DatabaseIcon,
  PaletteIcon,
  PresentationIcon,
  ShieldCheckIcon,
  SparklesIcon,
  UsersIcon,
} from "lucide-react";
import { coverBackground, coverKind, type CoverKind } from "@/lib/event-cover";
import { cn } from "@/lib/utils";

const ICONS: Record<CoverKind, React.ComponentType<{ className?: string }>> = {
  ai: SparklesIcon,
  code: CodeIcon,
  cloud: CloudIcon,
  data: DatabaseIcon,
  design: PaletteIcon,
  career: BriefcaseIcon,
  community: UsersIcon,
  showcase: PresentationIcon,
  security: ShieldCheckIcon,
  general: CalendarIcon,
};

type Props = {
  title: string;
  posterUrl?: string | null;
  /** Size and shape come from the parent, e.g. "aspect-video w-full" or "size-10 rounded-md". */
  className?: string;
  /** Tailwind size for the fallback icon. */
  iconClassName?: string;
  imageClassName?: string;
};

/**
 * Cover image for an event: the uploaded poster when there is one, otherwise a
 * generated cover (themed by the event title) so every event has an image.
 * A poster that fails to load falls back to the generated cover as well.
 */
export function EventCover({ title, posterUrl, className, iconClassName, imageClassName }: Props) {
  const [failedUrl, setFailedUrl] = React.useState<string | null>(null);
  const url = posterUrl?.trim() || null;

  if (url && failedUrl !== url) {
    return (
      <div className={cn("relative overflow-hidden bg-muted", className)} data-testid="event-cover">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={title}
          loading="lazy"
          onError={() => setFailedUrl(url)}
          className={cn("h-full w-full object-cover", imageClassName)}
        />
      </div>
    );
  }

  const Icon = ICONS[coverKind(title)];
  return (
    <div
      className={cn("relative flex items-center justify-center overflow-hidden", className)}
      style={{ backgroundImage: coverBackground(title) }}
      role="img"
      aria-label={`${title} cover`}
      data-testid="event-cover"
    >
      <Icon className={cn("size-1/3 max-h-16 max-w-16 text-white/85 drop-shadow-sm", iconClassName)} />
    </div>
  );
}
