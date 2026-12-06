import { CheckCircle2, LoaderCircle } from "lucide-react";

interface ActionFeedbackProps {
  state: "pending" | "success";
  message: string;
}

export function ActionFeedback({ state, message }: ActionFeedbackProps) {
  const Icon = state === "pending" ? LoaderCircle : CheckCircle2;

  return (
    <p
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className={`action-feedback action-feedback--${state}`}
    >
      <Icon aria-hidden="true" className={state === "pending" ? "animate-spin" : ""} />
      <span>{message}</span>
    </p>
  );
}

export function UnsavedChangesNotice() {
  return (
    <p className="unsaved-changes-notice">
      You have unsaved changes. Save your work before leaving this page.
    </p>
  );
}
