import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  buildSortingStudentPayload,
  evaluateSortingSubmission,
} from "../evaluator";
import { sortingConfigSchema } from "../schema";
import { SortingGame } from "../SortingGame";

const SEQUENCE_CONFIG = sortingConfigSchema.parse({
  mode: "sequence",
  items: [
    { id: "s1", label: "Evaporation", target: "1" },
    { id: "s2", label: "Condensation", target: "2" },
    { id: "s3", label: "Precipitation", target: "3" },
  ],
});

const CATEGORY_CONFIG = sortingConfigSchema.parse({
  mode: "category",
  items: [
    { id: "c1", label: "Ice", target: "Solid" },
    { id: "c2", label: "Steam", target: "Gas" },
  ],
});

describe("Sorting Challenge template", () => {
  it("strips target answer keys and presents items in alphabetical order", () => {
    const seqPayload = buildSortingStudentPayload(SEQUENCE_CONFIG);
    expect(seqPayload.items.map((i) => i.label)).toEqual([
      "Condensation",
      "Evaporation",
      "Precipitation",
    ]);
    expect("target" in seqPayload.items[0]!).toBe(false);

    const catPayload = buildSortingStudentPayload(CATEGORY_CONFIG);
    expect(catPayload.categories).toEqual(["Gas", "Solid"]);
  });

  it("evaluates sequence and category submissions and blocks forged/duplicate IDs", () => {
    const seqPass = evaluateSortingSubmission(
      SEQUENCE_CONFIG,
      {
        template: "sorting",
        mode: "sequence",
        orderedIds: ["s1", "s2", "s3"],
      },
      70
    );
    expect(seqPass.scorePercent).toBe(100);
    expect(seqPass.passed).toBe(true);

    expect(() =>
      evaluateSortingSubmission(SEQUENCE_CONFIG, {
        template: "sorting",
        mode: "sequence",
        orderedIds: ["s1", "s1", "s3"],
      })
    ).toThrow("exactly once");

    const catPass = evaluateSortingSubmission(
      CATEGORY_CONFIG,
      {
        template: "sorting",
        mode: "category",
        assignments: { c1: "Solid", c2: "Gas" },
      },
      70
    );
    expect(catPass.scorePercent).toBe(100);
    expect(catPass.passed).toBe(true);
  });

  it("supports accessible Move Up / Move Down buttons without drag-and-drop", () => {
    const payload = buildSortingStudentPayload(SEQUENCE_CONFIG);
    // Initial alphabetical order: Condensation (s2), Evaporation (s1), Precipitation (s3)
    const onSubmit = vi.fn();

    render(
      <SortingGame
        payload={payload}
        isSubmitting={false}
        result={null}
        onSubmit={onSubmit}
        onRetry={vi.fn()}
      />
    );

    fireEvent.click(screen.getByLabelText("Move Evaporation up"));
    fireEvent.click(screen.getByRole("button", { name: "Submit Arrangement" }));

    expect(onSubmit).toHaveBeenCalledWith({
      template: "sorting",
      mode: "sequence",
      orderedIds: ["s1", "s2", "s3"],
    });
  });
});
