"use client";

import { useEffect, useState } from "react";
import { ActionFeedback } from "./action-feedback";

export function announceSaved(message: string) {
  window.dispatchEvent(new CustomEvent("questlearn:saved", { detail: message }));
}

export function SaveConfirmation() {
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    function receive(event: Event) {
      const detail: unknown = (event as CustomEvent).detail;
      if (typeof detail === "string") setMessage(detail);
    }
    window.addEventListener("questlearn:saved", receive);
    return () => window.removeEventListener("questlearn:saved", receive);
  }, []);
  if (!message) return null;
  return (
    <div className="fixed bottom-4 left-4 right-4 z-50 flex items-center gap-3 rounded-lg border bg-background p-3 shadow-lg sm:left-auto sm:max-w-md">
      <ActionFeedback state="success" message={message} />
      <button type="button" aria-label="Dismiss save confirmation" onClick={() => setMessage(null)} className="rounded px-3 py-2">Dismiss</button>
    </div>
  );
}
