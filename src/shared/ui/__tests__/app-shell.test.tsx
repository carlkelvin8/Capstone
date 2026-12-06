import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "../app-shell";

const navigation = vi.hoisted(() => ({ pathname: "/teacher/classes" }));

vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
}));

vi.mock("next/link", () => ({
  default: ({ href, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props} />
  ),
}));

afterEach(() => {
  cleanup();
  navigation.pathname = "/teacher/classes";
});

const navItems = [
  { href: "/teacher", label: "Overview", icon: "overview" as const },
  { href: "/teacher/classes", label: "Classes", icon: "classes" as const },
];

describe("AppShell accessibility navigation", () => {
  it("provides a working skip link and keyboard target in sidebar layouts", () => {
    render(
      <AppShell
        portalLabel="Teacher"
        userDisplayName="Alex Rivera"
        userRole="teacher"
        navItems={navItems}
        layout="sidebar"
      >
        <h1>Classes</h1>
      </AppShell>
    );

    expect(screen.getByRole("link", { name: "Skip to main content" })).toHaveAttribute(
      "href",
      "#main-content"
    );
    expect(screen.getByRole("main")).toHaveAttribute("id", "main-content");
    const classLinks = screen.getAllByRole("link", { name: "Classes" });
    expect(classLinks).toHaveLength(2);
    for (const link of classLinks) {
      expect(link).toHaveAttribute("aria-current", "page");
    }
  });

  it("does not announce a parent section as the current page", () => {
    navigation.pathname = "/teacher/classes/class-123";
    render(
      <AppShell
        portalLabel="Teacher"
        userDisplayName="Alex Rivera"
        userRole="teacher"
        navItems={navItems}
      >
        <h1>Class details</h1>
      </AppShell>
    );

    const classLinks = screen.getAllByRole("link", { name: "Classes" });
    expect(classLinks).toHaveLength(2);
    for (const link of classLinks) {
      expect(link).not.toHaveAttribute("aria-current");
      expect(link).toHaveClass("bg-secondary");
    }
  });
});
