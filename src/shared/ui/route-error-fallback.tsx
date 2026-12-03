"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface RouteErrorFallbackProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export function RouteErrorFallback({
  error,
  reset,
}: RouteErrorFallbackProps) {
  useEffect(() => {
    console.error("QuestLearn route failed to render", error);
  }, [error]);

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-2xl items-center px-6 py-16">
      <section
        aria-labelledby="route-error-title"
        role="alert"
        className="w-full rounded-2xl border border-amber-200/20 bg-slate-950/70 p-8 text-center shadow-2xl"
      >
        <AlertTriangle
          className="mx-auto mb-4 h-10 w-10 text-amber-200"
          aria-hidden="true"
        />
        <h1 id="route-error-title" className="text-2xl font-semibold text-white">
          This workspace could not load
        </h1>
        <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-slate-300">
          Something went wrong while loading this page. Your account data has
          not been changed. Try again in a moment or return to QuestLearn.
        </p>
        {error.digest ? (
          <p className="mt-3 text-xs text-slate-400">
            Reference: <code>{error.digest}</code>
          </p>
        ) : null}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-amber-200 px-4 py-2 font-medium text-slate-950 transition hover:bg-amber-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Try again
          </button>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center rounded-lg border border-white/20 px-4 py-2 font-medium text-white transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Return to QuestLearn
          </Link>
        </div>
      </section>
    </div>
  );
}
