"use client";

import type { ReactNode } from "react";
import { useActionState, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { Eye, EyeOff, KeyRound, Mail } from "lucide-react";

import {
  sendMagicLinkAction,
  signInWithOAuthAction,
  signInWithPasswordAction,
  type LoginActionState,
} from "@/app/login/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { recoverLoginConnection } from "./recover-connection";

const passwordActionWithRecovery = recoverLoginConnection(
  signInWithPasswordAction,
  "The connection dropped before sign-in could be confirmed. Check your signal, then try again.",
);
const magicActionWithRecovery = recoverLoginConnection(
  sendMagicLinkAction,
  "The connection dropped before we could confirm your request. Check your inbox before trying again.",
);
const subscribeHydration = () => () => {};
const hydratedSnapshot = () => true;
const serverSnapshot = () => false;

const initialState: LoginActionState = {
  message: null,
  status: "idle",
};

export function LoginForm({
  error,
  next,
  joining = false,
}: {
  error?: string | null;
  next?: string | null;
  joining?: boolean;
}) {
  // Keep native Server Function metadata in the HTML until hydration finishes.
  const hydrated = useSyncExternalStore(subscribeHydration, hydratedSnapshot, serverSnapshot);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [magicEmail, setMagicEmail] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const magicEmailInputRef = useRef<HTMLInputElement>(null);
  const [passwordState, passwordAction, passwordPending] = useActionState(
    hydrated ? passwordActionWithRecovery : signInWithPasswordAction,
    initialState,
  );
  const [magicState, magicAction, magicPending] = useActionState(
    hydrated ? magicActionWithRecovery : sendMagicLinkAction,
    initialState,
  );

  const passwordMessage =
    passwordState.status === "idle" ? error : (passwordState.message ?? error);
  const passwordIsError =
    passwordState.status === "idle" ? Boolean(error) : passwordState.status === "error";
  const magicMessage = magicState.message;
  const magicIsError = magicState.status === "error";

  useEffect(() => {
    if (!passwordIsError) return;
    return replayErrorShake(passwordInputRef.current);
  }, [error, passwordIsError, passwordState]);

  useEffect(() => {
    if (!magicIsError) return;
    return replayErrorShake(magicEmailInputRef.current);
  }, [magicIsError, magicState]);

  const emailLinkForm = (
    <div className="grid min-w-0 gap-3">
      {!joining && (
        <p className="text-sm leading-5 text-[var(--ios-secondary-label)] lg:text-slate-600">
          New here or forgotten your password? Request a secure sign-in link.
        </p>
      )}
      <form
        action={magicAction}
        className="grid gap-2"
        aria-describedby={magicMessage ? "magic-login-message" : undefined}
        noValidate
      >
        {next ? <input type="hidden" name="next" value={next} /> : null}
        <label
          className="grid gap-2 text-[15px] font-medium text-[var(--ios-label)] lg:text-sm lg:text-slate-800"
          htmlFor="magic-email"
        >
          <span>Email for a secure link</span>
          <Input
            ref={magicEmailInputRef}
            value={magicEmail}
            onChange={(event) => setMagicEmail(event.target.value)}
            aria-describedby={magicMessage ? "magic-login-message" : undefined}
            id="magic-email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder="you@example.com"
            aria-invalid={magicIsError}
            className={`t-input h-[3.125rem] rounded-xl border-[var(--ios-separator)] bg-[var(--ios-grouped-surface)] px-3.5 text-[17px] text-[var(--ios-label)] shadow-none placeholder:text-[var(--ios-tertiary-label)] focus-visible:ring-[var(--ios-tint)] lg:h-12 lg:rounded-lg lg:border-slate-200 lg:bg-white lg:px-2.5 lg:text-base lg:text-slate-950 lg:placeholder:text-slate-400 lg:focus-visible:ring-ring/50 ${magicIsError ? "is-error is-shaking" : ""}`}
          />
        </label>
        <Button
          type="submit"
          variant={joining ? "default" : "outline"}
          size="lg"
          disabled={magicPending}
          aria-busy={magicPending}
          className={
            joining
              ? "h-[3.125rem] w-full rounded-xl bg-[var(--ios-action)] text-base font-semibold text-white lg:h-12 lg:bg-[#0B7A3B]"
              : "h-[3.125rem] w-full rounded-xl border-[var(--ios-separator)] bg-[var(--ios-grouped-surface)] text-[17px] font-semibold text-[var(--ios-label)] shadow-none active:scale-[0.985] hover:bg-[var(--ios-fill)] hover:text-[var(--ios-label)] focus-visible:ring-[var(--ios-tint)] lg:h-12 lg:rounded-lg lg:border-slate-200 lg:bg-white lg:text-sm lg:font-medium lg:text-slate-900 lg:hover:bg-slate-100 lg:hover:text-slate-900 lg:focus-visible:ring-ring/50 lg:active:scale-100"
          }
        >
          <Mail className="size-4" />
          {magicPending ? "Sending…" : "Email me a secure link"}
        </Button>
        {magicMessage ? (
          <p
            id="magic-login-message"
            role={magicIsError ? "alert" : "status"}
            className={
              magicIsError
                ? "rounded-xl border border-[var(--ios-separator)] bg-[var(--ios-secondary-surface)] px-3 py-2.5 text-[15px] leading-5 text-[var(--ios-label)] lg:rounded-lg lg:border-amber-200 lg:bg-amber-50 lg:py-2 lg:text-sm lg:text-amber-900"
                : "rounded-xl border border-[var(--ios-separator)] bg-[var(--ios-secondary-surface)] px-3 py-2.5 text-[15px] leading-5 text-[var(--ios-label)] lg:rounded-lg lg:border-emerald-200 lg:bg-emerald-50 lg:py-2 lg:text-sm lg:text-emerald-900"
            }
            aria-live={magicIsError ? "assertive" : "polite"}
          >
            {magicMessage}
          </p>
        ) : null}
      </form>
    </div>
  );
  return (
    <div className="grid min-w-0 gap-4">
      {!joining && (
        <>
          <form
            action={passwordAction}
            className="grid gap-3.5 lg:gap-3"
            aria-describedby={passwordMessage ? "password-login-message" : undefined}
            noValidate
          >
            {next ? <input type="hidden" name="next" value={next} /> : null}
            <label
              className="grid gap-2 text-[15px] font-medium text-[var(--ios-label)] lg:text-sm lg:text-slate-800"
              htmlFor="email"
            >
              Email
              <Input
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                aria-invalid={passwordIsError}
                aria-describedby={passwordMessage ? "password-login-message" : undefined}
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                inputMode="email"
                placeholder="you@example.com"
                className="h-[3.125rem] rounded-xl border-[var(--ios-separator)] bg-[var(--ios-secondary-surface)] px-3.5 text-[17px] text-[var(--ios-label)] shadow-none placeholder:text-[var(--ios-tertiary-label)] focus-visible:ring-[var(--ios-tint)] lg:h-12 lg:rounded-lg lg:border-slate-200 lg:bg-white lg:px-2.5 lg:text-base lg:text-slate-950 lg:placeholder:text-slate-400 lg:focus-visible:ring-ring/50"
              />
            </label>
            <div className="relative grid gap-2 text-[15px] font-medium text-[var(--ios-label)] lg:text-sm lg:text-slate-800">
              <label htmlFor="password">Password</label>
              <Input
                ref={passwordInputRef}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                aria-describedby={passwordMessage ? "password-login-message" : undefined}
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Your password"
                aria-invalid={passwordIsError}
                className={`t-input h-[3.125rem] rounded-xl border-[var(--ios-separator)] bg-[var(--ios-secondary-surface)] px-3.5 text-[17px] text-[var(--ios-label)] shadow-none placeholder:text-[var(--ios-tertiary-label)] focus-visible:ring-[var(--ios-tint)] lg:h-12 lg:rounded-lg lg:border-slate-200 lg:bg-white lg:px-2.5 lg:text-base lg:text-slate-950 lg:placeholder:text-slate-400 lg:focus-visible:ring-ring/50 pr-12 lg:pr-12 ${passwordIsError ? "is-error is-shaking" : ""}`}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute right-0.5 bottom-0.5 size-11 text-[var(--ios-secondary-label)] lg:text-slate-600"
                disabled={!hydrated}
                aria-controls="password"
                aria-pressed={showPassword}
                onClick={() => setShowPassword((value) => !value)}
              >
                <span className="sr-only">{showPassword ? "Hide password" : "Show password"}</span>
                {showPassword ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
              </Button>
            </div>
            <Button
              type="submit"
              size="lg"
              disabled={passwordPending}
              aria-busy={passwordPending}
              className="h-[3.125rem] rounded-xl bg-[var(--ios-action)] text-[17px] font-semibold text-white shadow-none active:scale-[0.985] hover:bg-[var(--ios-action-pressed)] focus-visible:ring-[var(--ios-tint)] lg:h-12 lg:rounded-lg lg:bg-[#0B7A3B] lg:text-sm lg:font-medium lg:shadow-[0_8px_18px_rgba(11,122,59,0.18)] lg:hover:bg-[#064E3B] lg:focus-visible:ring-ring/50 lg:active:scale-100"
            >
              <KeyRound className="size-4" />
              {passwordPending ? "Signing in…" : "Sign in with password"}
            </Button>
            {passwordMessage ? (
              <p
                id="password-login-message"
                role="alert"
                className={
                  passwordIsError
                    ? "rounded-xl border border-[var(--ios-separator)] bg-[var(--ios-secondary-surface)] px-3 py-2.5 text-[15px] leading-5 text-[var(--ios-label)] lg:rounded-lg lg:border-amber-200 lg:bg-amber-50 lg:py-2 lg:text-sm lg:text-amber-900"
                    : "rounded-xl border border-[var(--ios-separator)] bg-[var(--ios-secondary-surface)] px-3 py-2.5 text-[15px] leading-5 text-[var(--ios-label)] lg:rounded-lg lg:border-emerald-200 lg:bg-emerald-50 lg:py-2 lg:text-sm lg:text-emerald-900"
                }
                aria-live="assertive"
              >
                {passwordMessage}
              </p>
            ) : null}
          </form>
        </>
      )}
      {joining && emailLinkForm}
      <div className="flex items-center gap-3">
        <div className="h-px flex-1 bg-[var(--ios-separator)] lg:bg-slate-200" />
        <p className="text-[13px] font-medium text-[var(--ios-secondary-label)] lg:text-xs lg:uppercase lg:text-slate-500">
          or
        </p>
        <div className="h-px flex-1 bg-[var(--ios-separator)] lg:bg-slate-200" />
      </div>

      <div className="grid gap-2">
        <form action={signInWithOAuthAction}>
          <input type="hidden" name="provider" value="google" />
          {next ? <input type="hidden" name="next" value={next} /> : null}
          <OAuthButton icon={<GoogleIcon />} label="Continue with Google" />
        </form>
      </div>

      {!joining ? (
        emailLinkForm
      ) : (
        <p className="text-center text-sm">
          Already a member?{" "}
          <Link
            className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
            href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"}
          >
            Sign in with your password
          </Link>
        </p>
      )}
      <p className="text-xs leading-5 text-[var(--ios-secondary-label)] lg:text-slate-600">
        Read the{" "}
        <Link className="underline underline-offset-4" href="/terms">
          terms and conditions
        </Link>{" "}
        and{" "}
        <Link className="underline underline-offset-4" href="/privacy">
          privacy policy
        </Link>{" "}
        for account details.
      </p>
    </div>
  );
}

function replayErrorShake(element: HTMLElement | null) {
  if (!element || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  element.classList.remove("is-shaking");
  void element.offsetWidth;
  element.classList.add("is-shaking");
  const timer = window.setTimeout(() => element.classList.remove("is-shaking"), 300);
  return () => {
    window.clearTimeout(timer);
    element.classList.remove("is-shaking");
  };
}

function OAuthButton({
  icon,
  label,
  className = "border-[var(--ios-separator)] bg-[var(--ios-grouped-surface)] text-[var(--ios-label)] hover:bg-[var(--ios-fill)] hover:text-[var(--ios-label)] lg:border-[#DADCE0] lg:bg-white lg:text-[#3C4043] lg:hover:bg-white lg:hover:text-[#202124]",
}: {
  icon: ReactNode;
  label: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <Button
      disabled={pending}
      aria-busy={pending}
      type="submit"
      variant="outline"
      size="lg"
      className={`h-[3.125rem] w-full justify-center rounded-xl text-[17px] font-semibold shadow-none active:scale-[0.985] focus-visible:ring-[var(--ios-tint)] lg:h-12 lg:rounded-lg lg:text-base lg:shadow-sm lg:focus-visible:ring-ring/50 lg:active:scale-100 ${className}`}
    >
      {icon}
      {pending ? "Opening sign-in…" : label}
    </Button>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M21.6 12.2c0-.7-.1-1.3-.2-1.9H12v3.6h5.4a4.6 4.6 0 0 1-2 3v2.4h3.2c1.8-1.7 3-4.1 3-7.1Z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.7 0 5-0.9 6.6-2.5l-3.2-2.4c-.9.6-2 .9-3.4.9-2.6 0-4.8-1.8-5.6-4.1H3.1v2.5A10 10 0 0 0 12 22Z"
      />
      <path
        fill="#FBBC05"
        d="M6.4 13.9A6 6 0 0 1 6 12c0-.7.1-1.3.4-1.9V7.6H3.1A10 10 0 0 0 2 12c0 1.6.4 3.1 1.1 4.4l3.3-2.5Z"
      />
      <path
        fill="#EA4335"
        d="M12 6c1.5 0 2.8.5 3.9 1.5l2.9-2.9A9.7 9.7 0 0 0 12 2a10 10 0 0 0-8.9 5.6l3.3 2.5C7.2 7.8 9.4 6 12 6Z"
      />
    </svg>
  );
}
