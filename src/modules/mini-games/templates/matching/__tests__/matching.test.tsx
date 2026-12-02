import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  buildMatchingStudentPayload,
  evaluateMatchingSubmission,
} from "../evaluator";
import { MatchingGame } from "../MatchingGame";
import { matchingConfigSchema } from "../schema";

const SAMPLE_CONFIG = matchingConfigSchema.parse({
  pairs: [
    {
      id: "p1",
      leftLabel: "Photosynthesis",
      rightLabel: "Converts sunlight into chemical energy",
      feedback: "Occurs in chloroplasts.",
    },
    {
      id: "p2",
      leftLabel: "Mitochondria",
      rightLabel: "Produces ATP through cellular respiration",
      feedback: "Powerhouse of the cell.",
    },
  ],
});

describe("Matching Challenge template", () => {
  it("separates left items from sorted right options without leaking pair mapping", () => {
    const payload = buildMatchingStudentPayload(SAMPLE_CONFIG);
    expect(payload.leftItems).toEqual([
      { id: "p1", label: "Photosynthesis", imageUrl: null },
      { id: "p2", label: "Mitochondria", imageUrl: null },
    ]);
    expect(payload.rightOptions).toEqual([
      "Converts sunlight into chemical energy",
      "Produces ATP through cellular respiration",
    ]);
  });

  it("evaluates pair associations accurately and rejects forged options", () => {
    const passRes = evaluateMatchingSubmission(
      SAMPLE_CONFIG,
      {
        template: "matching",
        matches: {
          p1: "Converts sunlight into chemical energy",
          p2: "Produces ATP through cellular respiration",
        },
      },
      70
    );
    expect(passRes.scorePercent).toBe(100);
    expect(passRes.passed).toBe(true);

    expect(() =>
      evaluateMatchingSubmission(SAMPLE_CONFIG, {
        template: "matching",
        matches: {
          p1: "Forged option",
          p2: "Produces ATP through cellular respiration",
        },
      })
    ).toThrow("not a valid option");
  });

  it("renders accessible select controls and submits associations", () => {
    const payload = buildMatchingStudentPayload(SAMPLE_CONFIG);
    const onSubmit = vi.fn();

    render(
      <MatchingGame
        payload={payload}
        isSubmitting={false}
        result={null}
        onSubmit={onSubmit}
        onRetry={vi.fn()}
      />
    );

    fireEvent.change(
      screen.getByLabelText("Select match for Photosynthesis"),
      { target: { value: "Converts sunlight into chemical energy" } }
    );
    fireEvent.change(
      screen.getByLabelText("Select match for Mitochondria"),
      { target: { value: "Produces ATP through cellular respiration" } }
    );
    fireEvent.click(screen.getByRole("button", { name: "Submit Matches" }));

    expect(onSubmit).toHaveBeenCalledWith({
      template: "matching",
      matches: {
        p1: "Converts sunlight into chemical energy",
        p2: "Produces ATP through cellular respiration",
      },
    });
  });
});
