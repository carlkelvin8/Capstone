import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import Link from "next/link";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ActionFeedback, UnsavedChangesNotice } from "../action-feedback";
import { useUnsavedChangesGuard } from "../use-unsaved-changes-guard";

function DirtyPage({ onNavigate = () => {} }: { onNavigate?: () => void }) {
  useUnsavedChangesGuard(true);
  return (
    <Link href="/teacher/classes" onClick={(event) => { onNavigate(); event.preventDefault(); }}>
      Leave editor
    </Link>
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("form feedback and unsaved changes", () => {
  it("announces pending and success feedback politely", () => {
    const { rerender } = render(<ActionFeedback state="pending" message="Saving lesson…" />);
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
    expect(screen.getByRole("status")).toHaveTextContent("Saving lesson…");

    rerender(<ActionFeedback state="success" message="Lesson saved." />);
    expect(screen.getByRole("status")).toHaveTextContent("Lesson saved.");
  });

  it("warns before an internal link leaves a dirty editor", () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    const onNavigate = vi.fn();
    render(<DirtyPage onNavigate={onNavigate} />);
    fireEvent.click(screen.getByRole("link", { name: "Leave editor" }));
    expect(window.confirm).toHaveBeenCalledWith(
      "You have unsaved changes. Leave this page and discard them?"
    );
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it("allows leaving after the user confirms", () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const onNavigate = vi.fn();
    render(<DirtyPage onNavigate={onNavigate} />);
    fireEvent.click(screen.getByRole("link", { name: "Leave editor" }));
    expect(onNavigate).toHaveBeenCalledOnce();
  });

  it.each(["back", "forward", "multiple entries"])("cancels %s traversal before history changes", () => {
    const navigation = new EventTarget();
    vi.stubGlobal("navigation", navigation);
    vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<DirtyPage />);
    const event = new Event("navigate", { cancelable: true });
    Object.assign(event, { navigationType: "traverse", hashChange: false });
    navigation.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    vi.unstubAllGlobals();
  });

  it("shows a persistent reminder while edits are unsaved", () => {
    render(<UnsavedChangesNotice />);
    expect(screen.getByText(/unsaved changes/i)).toBeInTheDocument();
  });
});
