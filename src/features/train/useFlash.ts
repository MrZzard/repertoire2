import { useRef, useState } from "react";

/** The board's short green or red flash after a right or a wrong move: the class to set, and the trigger. */
export function useFlash() {
  const [flash, setFlash] = useState<"" | "flash-good" | "flash-bad">("");
  const t = useRef<ReturnType<typeof setTimeout>>(undefined);
  const trigger = (f: "flash-good" | "flash-bad") => {
    setFlash(f);
    clearTimeout(t.current);
    t.current = setTimeout(() => setFlash(""), 600);
  };
  return [flash, trigger] as const;
}
