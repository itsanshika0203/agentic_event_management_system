"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronLeftIcon, Grid2x2PlusIcon } from "lucide-react";
import { BRAND } from "@/lib/brand";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/layout/theme-toggle";

interface AuthPageProps {
  title: string;
  description: string;
  children: React.ReactNode;
}

export function AuthPage({ title, description, children }: AuthPageProps) {
  return (
    <main className="relative min-h-screen lg:grid lg:grid-cols-2">
      <div className="relative hidden h-full flex-col border-r bg-zinc-950 p-10 text-white lg:flex">
        {/* Background photo */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/pexels-nolandlive-26447533.jpg"
          alt="Live event atmosphere"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/45" />

        <Link href="/" className="z-10 flex w-fit items-center gap-2 text-white">
          <Grid2x2PlusIcon className="size-6" />
          <p className="text-xl font-semibold">{BRAND.name}</p>
        </Link>

        <div className="z-10 mt-auto">
          <blockquote className="space-y-2">
            <p className="text-xl text-white/95">
              &ldquo;Run events by just asking—search schedules, verify venue availability, and
              register attendees in seconds.&rdquo;
            </p>
            <footer className="font-mono text-sm font-semibold text-white/80">
              ~ {BRAND.name} &middot; {BRAND.tagline}
            </footer>
          </blockquote>
        </div>
      </div>

      <div className="relative flex min-h-screen flex-col justify-center p-4 sm:p-8">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 overflow-hidden opacity-60"
        >
          <div className="absolute top-0 right-0 h-160 w-96 -translate-y-44 rounded-full bg-[radial-gradient(68.54%_68.72%_at_55.02%_31.46%,--theme(--color-foreground/.06)_0,hsla(0,0%,55%,.02)_50%,--theme(--color-foreground/.01)_80%)]" />
          <div className="absolute top-0 right-0 h-160 w-60 translate-x-[5%] -translate-y-1/2 rounded-full bg-[radial-gradient(50%_50%_at_50%_50%,--theme(--color-foreground/.04)_0,--theme(--color-foreground/.01)_80%,transparent_100%)]" />
        </div>

        <Button
          variant="ghost"
          className="absolute top-6 left-4 sm:left-6"
          render={<Link href="/" />}
          nativeButton={false}
        >
          <ChevronLeftIcon className="me-1.5 size-4" />
          Home
        </Button>

        <div className="absolute top-6 right-4 sm:right-6">
          <ThemeToggle />
        </div>

        <div className="mx-auto w-full max-w-sm space-y-5 pt-12 lg:pt-0">
          <Link href="/" className="flex w-fit items-center gap-2 lg:hidden">
            <Grid2x2PlusIcon className="size-6" />
            <p className="text-xl font-semibold">{BRAND.name}</p>
          </Link>

          <div className="flex flex-col space-y-1">
            <h1 className="font-heading text-2xl font-bold tracking-tight">{title}</h1>
            <p className="text-sm text-muted-foreground">{description}</p>
          </div>

          {children}
        </div>
      </div>
    </main>
  );
}
