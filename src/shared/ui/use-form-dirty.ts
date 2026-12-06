import { useEffect, useRef } from "react";

function snapshot(form: HTMLFormElement) {
  return JSON.stringify(Array.from(new FormData(form).entries()).map(([key, value]) =>
    [key, typeof value === "string" ? value : value.name ? `${value.name}:${value.size}:${value.lastModified}` : ""]
  ));
}

export function useFormDirty(setDirty: (value: boolean) => void) {
  const ref = useRef<HTMLFormElement>(null);
  const baseline = useRef<string | null>(null);
  useEffect(() => {
    if (ref.current) baseline.current = snapshot(ref.current);
  }, []);
  function onChange() {
    if (ref.current) setDirty(snapshot(ref.current) !== baseline.current);
  }
  return { ref, onChange };
}
