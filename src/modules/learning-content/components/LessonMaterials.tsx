import { isLessonResourceUrl } from "../media-validation";
import Image from "next/image";

export function LessonMaterials({urls, imageUrl}: {urls: string[]; imageUrl?: string | null}) {
  const resources = [...new Set([...(imageUrl ? [imageUrl] : []), ...urls])].filter(url => isLessonResourceUrl(url) || /^\/uploads\/[a-zA-Z0-9/._-]+$/.test(url));
  if (!resources.length) return null;
  return <section aria-label="Lesson files and media" className="space-y-4">
    <h2 className="text-lg font-semibold">Lesson files and media</h2>
    {resources.map((url, index) => {
      const local = url.startsWith("/api/learning-assets/") || url.startsWith("/uploads/");
      const filename = url.split("/").pop()?.split("?")[0] ?? "";
      const name = local ? filename.replace(/^[0-9a-f-]{36}-/, "") : `Resource ${index + 1}`;
      const ext = filename.split(".").pop()?.toLowerCase();
      return <div key={url} className="space-y-2 rounded-lg border bg-card p-4">
        <a href={url} target="_blank" rel="noopener noreferrer" className="break-all text-sm font-medium underline">Open / download {name}</a>
        {local && ["png", "jpg", "jpeg", "webp", "gif"].includes(ext ?? "") ? <Image unoptimized src={url} alt={name} width={1200} height={800} className="h-auto max-h-[32rem] max-w-full rounded object-contain" /> : null}
        {local && ["mp4", "webm"].includes(ext ?? "") ? <video src={url} controls playsInline preload="metadata" aria-label={name} className="max-h-[32rem] w-full rounded bg-black"><a href={url}>Download video</a></video> : null}
        {local && ["mp3", "wav", "ogg"].includes(ext ?? "") ? <audio src={url} controls preload="metadata" aria-label={name} className="w-full"><a href={url}>Download audio</a></audio> : null}
        {local && ["docx", "pptx", "xlsx"].includes(ext ?? "") ? <p className="text-xs text-muted-foreground">Download to open in your document app.</p> : null}
      </div>;
    })}
  </section>;
}
