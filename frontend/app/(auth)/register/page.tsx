"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AtSignIcon,
  CheckCircle2Icon,
  CircleIcon,
  EyeIcon,
  EyeOffIcon,
  Loader2Icon,
  LockIcon,
  UserIcon,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { ApiError, toUserMessage } from "@/lib/errors";
import { RegisterInputSchema, type RegisterInput } from "@/lib/types";
import { AuthPage } from "@/components/ui/auth-page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function RegisterPage() {
  const router = useRouter();
  const { register: registerUser, isAuthenticated, isLoading } = useAuth();
  const [showPassword, setShowPassword] = React.useState(false);

  React.useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.replace("/dashboard");
    }
  }, [isLoading, isAuthenticated, router]);

  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(RegisterInputSchema),
    defaultValues: { name: "", email: "", password: "" },
  });

  const pwd = watch("password") || "";
  const rules = [
    { label: "At least 8 characters", ok: pwd.length >= 8 },
    { label: "At least one letter", ok: /[A-Za-z]/.test(pwd) },
    { label: "At least one number", ok: /[0-9]/.test(pwd) },
  ];

  const onSubmit = async (data: RegisterInput) => {
    try {
      await registerUser(data);
      toast.success("Account created! Please sign in.");
      router.push("/login");
    } catch (err) {
      if (err instanceof ApiError && err.fields) {
        for (const [field, msg] of Object.entries(err.fields)) {
          if (field === "name" || field === "email" || field === "password") {
            setError(field, { message: msg });
          }
        }
      }
      toast.error(toUserMessage(err));
    }
  };

  return (
    <AuthPage
      title="Create an account"
      description="Register to browse events, book seats, and chat with the AI assistant."
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="name">Full name</Label>
          <div className="relative">
            <Input
              id="name"
              type="text"
              autoComplete="name"
              autoFocus
              placeholder="Alex Rivera"
              className="ps-9"
              aria-invalid={Boolean(errors.name)}
              {...register("name")}
            />
            <div className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3 text-muted-foreground">
              <UserIcon className="size-4" aria-hidden="true" />
            </div>
          </div>
          {errors.name && (
            <p className="text-xs text-destructive">{errors.name.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <div className="relative">
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              className="ps-9"
              aria-invalid={Boolean(errors.email)}
              {...register("email")}
            />
            <div className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3 text-muted-foreground">
              <AtSignIcon className="size-4" aria-hidden="true" />
            </div>
          </div>
          {errors.email && (
            <p className="text-xs text-destructive">{errors.email.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Create a strong password"
              className="ps-9 pr-10"
              aria-invalid={Boolean(errors.password)}
              {...register("password")}
            />
            <div className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3 text-muted-foreground">
              <LockIcon className="size-4" aria-hidden="true" />
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute top-1/2 right-1 -translate-y-1/2"
              onClick={() => setShowPassword((prev) => !prev)}
            >
              {showPassword ? <EyeOffIcon className="size-4" /> : <EyeIcon className="size-4" />}
            </Button>
          </div>
          {errors.password && (
            <p className="text-xs text-destructive">{errors.password.message}</p>
          )}
          <ul className="space-y-1 pt-1">
            {rules.map((r) => (
              <li
                key={r.label}
                className={`flex items-center gap-1.5 text-xs ${
                  r.ok ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"
                }`}
              >
                {r.ok ? (
                  <CheckCircle2Icon className="size-3.5" />
                ) : (
                  <CircleIcon className="size-3.5" />
                )}
                <span>{r.label}</span>
              </li>
            ))}
          </ul>
        </div>

        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting && <Loader2Icon className="mr-2 size-4 animate-spin" />}
          Create account
        </Button>

        <p className="text-center text-xs text-muted-foreground">
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-foreground underline underline-offset-4">
            Sign in
          </Link>
        </p>
      </form>
    </AuthPage>
  );
}
