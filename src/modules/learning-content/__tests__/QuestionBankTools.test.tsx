import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QuestionBankTools } from "../components/QuestionBankTools";

const mocks = vi.hoisted(() => ({ save: vi.fn(), generate: vi.fn(), importCsv: vi.fn(), push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push, refresh: mocks.refresh }) }));
vi.mock("../question-bank-actions", () => ({ saveBankQuestion: mocks.save, generateBankQuiz: mocks.generate, importBankQuestions: mocks.importCsv }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("question bank recovery", () => {
  it("locks inputs during save and retains them when saving fails", async () => {
    let reject!: (error: Error) => void;
    mocks.save.mockImplementationOnce(() => new Promise((_, fail) => { reject = fail; }));
    render(<QuestionBankTools subjects={[{id: "science", name: "Science"}]}/>);
    const prompt = screen.getByLabelText("Question", {exact: true});
    fireEvent.change(prompt, {target: {value: "What is energy?"}});
    fireEvent.submit(prompt.closest("form")!);
    await waitFor(() => expect(prompt).toBeDisabled());
    reject(new Error("Connection interrupted."));
    await screen.findByRole("alert");
    await waitFor(() => expect(prompt).toBeEnabled());
    expect(prompt).toHaveValue("What is energy?");
  });
});
