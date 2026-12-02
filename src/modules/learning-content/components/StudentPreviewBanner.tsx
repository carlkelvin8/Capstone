import Link from "next/link";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";

interface StudentPreviewBannerProps {
  backHref: string;
  contentType: string;
  status: string;
  version: number;
}

export function StudentPreviewBanner({
  backHref,
  contentType,
  status,
  version,
}: StudentPreviewBannerProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-secondary/60 px-4 py-3 text-sm">
      <div className="flex items-center gap-2">
        <Badge variant="outline">Student Preview</Badge>
        <span className="text-muted-foreground">
          Previewing {contentType} ({status}, v{version})
        </span>
      </div>
      <Button asChild variant="outline" size="sm">
        <Link href={backHref}>Exit preview</Link>
      </Button>
    </div>
  );
}
