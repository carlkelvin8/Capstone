import { useEffect } from "react";

const LEAVE_WARNING = "You have unsaved changes. Leave this page and discard them?";

export function useUnsavedChangesGuard(
  isDirty: boolean,
  warningMessage = LEAVE_WARNING
) {
  useEffect(() => {
    if (!isDirty) return;

    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }

    function handleDocumentClick(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target;
      if (!(target instanceof Element)) return;
      const link = target.closest<HTMLAnchorElement>("a[href]");
      if (!link || link.target === "_blank" || link.hasAttribute("download")) return;

      const destination = new URL(link.href, window.location.href);
      if (destination.origin !== window.location.origin) return;
      if (
        destination.pathname === window.location.pathname &&
        destination.search === window.location.search
      ) {
        return;
      }

      if (!window.confirm(warningMessage)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }

    // The Navigation API can cancel a history traversal before the URL or React
    // tree changes. Never guess its direction with history.forward().
    const navigation = (window as Window & { navigation?: EventTarget }).navigation;
    function handleNavigate(event: Event) {
      const navigationEvent = event as Event & {
        navigationType?: string;
        hashChange?: boolean;
      };
      if (navigationEvent.navigationType !== "traverse" || navigationEvent.hashChange) return;
      if (event.cancelable && !window.confirm(warningMessage)) event.preventDefault();
    }
    navigation?.addEventListener("navigate", handleNavigate);
    function handleLeaveRequest(event: Event) {
      if (!window.confirm(warningMessage)) event.preventDefault();
    }
    window.addEventListener("questlearn:before-leave", handleLeaveRequest);

    window.addEventListener("beforeunload", handleBeforeUnload);
    document.addEventListener("click", handleDocumentClick, true);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("click", handleDocumentClick, true);
      navigation?.removeEventListener("navigate", handleNavigate);
      window.removeEventListener("questlearn:before-leave", handleLeaveRequest);
    };
  }, [isDirty, warningMessage]);
}

/** Call before programmatic navigation or session-ending actions. */
export function confirmLeavePage(): boolean {
  return window.dispatchEvent(new Event("questlearn:before-leave", { cancelable: true }));
}
