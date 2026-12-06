import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LessonForm } from "../components/LessonForm";
import { LessonMaterials } from "../components/LessonMaterials";

const mocks = vi.hoisted(() => ({save: vi.fn(async (_data: FormData) => ({ok: true, data: {id: "saved"}})), push: vi.fn(), refresh: vi.fn()}));
vi.mock("next/navigation", () => ({useRouter: () => ({push: mocks.push, refresh: mocks.refresh})}));
vi.mock("../actions", () => ({saveLessonCmsAction: mocks.save}));
const owner = "00000000-0000-4000-8000-000000000001";
const pdf = `/api/learning-assets/${owner}/00000000-0000-4000-8000-000000000002-notes.pdf`;
const video = `/api/learning-assets/${owner}/00000000-0000-4000-8000-000000000003-demo.mp4`;
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

describe("lesson media authoring", () => {
  it("uploads multiple files and saves the retained attachment list", async () => {
    const upload = vi.fn().mockResolvedValueOnce({ok: true, json: async () => ({url: pdf})}).mockResolvedValueOnce({ok: true, json: async () => ({url: video})});
    vi.stubGlobal("fetch", upload);
    const {container} = render(<LessonForm units={[{id: owner, title: "Science module"}]} moduleId={owner} />);
    fireEvent.change(screen.getByLabelText("Lesson files and media"), {target: {files: [new File(["pdf"], "notes.pdf"), new File(["video"], "demo.mp4")]}});
    await screen.findByText("demo.mp4");
    expect(upload).toHaveBeenCalledTimes(2);
    expect(screen.getAllByRole("button", {name: "Remove"})).toHaveLength(2);
    fireEvent.click(screen.getAllByRole("button", {name: "Remove"})[0]!);
    fireEvent.submit(container.querySelector("form")!);
    await waitFor(() => expect(mocks.save).toHaveBeenCalled());
    const submitted = mocks.save.mock.calls[0]![0];
    expect(submitted.getAll("attachmentUrls")).toEqual([video]);
    expect(submitted.get("moduleId")).toBe(owner);
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/teacher/content/lessons/saved"));
  });

  it("recognizes reverted edits and locks inputs while saving", async () => {
    let finish!: (value: {ok: boolean; data: {id: string}}) => void;
    mocks.save.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const {container} = render(<LessonForm units={[{id: owner, title: "Science module"}]} />);
    const title = screen.getByLabelText("Lesson Title");
    fireEvent.change(title, {target: {value: "New lesson"}});
    expect(screen.getByText(/You have unsaved changes/)).toBeInTheDocument();
    fireEvent.change(title, {target: {value: ""}});
    expect(screen.queryByText(/You have unsaved changes/)).toBeNull();
    fireEvent.submit(container.querySelector("form")!);
    await waitFor(() => expect(title).toBeDisabled());
    finish({ok: true, data: {id: "saved"}});
    await waitFor(() => expect(mocks.push).toHaveBeenCalled());
  });

  it("shows upload errors and re-enables save", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ok: false, json: async () => ({error: "File contents do not match the selected format."})}));
    render(<LessonForm units={[{id: owner, title: "Science module"}]} />);
    fireEvent.change(screen.getByLabelText("Lesson files and media"), {target: {files: [new File(["bad"], "bad.png")]}});
    await screen.findByText(/File contents do not match the selected format\./);
    expect(screen.getByRole("button", {name: "Save Lesson"})).toBeEnabled();
  });

  it("shows playable managed media and document downloads without embedding external sites", () => {
    const {container} = render(<LessonMaterials urls={[pdf, video, "https://school.example/activity.mp4", "javascript:alert(1)"]} />);
    expect(container.querySelector("video")?.getAttribute("src")).toBe(video);
    expect(container.querySelector("video")?.hasAttribute("controls")).toBe(true);
    expect(container.querySelectorAll("video")).toHaveLength(1);
    expect(screen.getByRole("link", {name: "Open / download notes.pdf"})).toHaveAttribute("href", pdf);
    expect(container.querySelector('a[href^="javascript:"]')).toBeNull();
  });
});
