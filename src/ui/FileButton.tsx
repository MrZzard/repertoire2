import {
  type CSSProperties,
  type ReactNode,
  type RefCallback,
  useCallback,
  useRef,
} from "react";

/** Makes an element a drop target for one file, read by `onFile`. Dropping is for the mouse; a FileButton beside it
 *  chooses the file from the keyboard. */
export function useFileDrop<T extends HTMLElement>(
  onFile: (file: File | undefined) => void,
): RefCallback<T> {
  const latest = useRef(onFile);
  latest.current = onFile;
  return useCallback((el: T | null) => {
    if (!el) return;
    const over = (e: DragEvent) => e.preventDefault();
    const drop = (e: DragEvent) => {
      e.preventDefault();
      latest.current(e.dataTransfer?.files?.[0]);
    };
    el.addEventListener("dragover", over);
    el.addEventListener("drop", drop);
    return () => {
      el.removeEventListener("dragover", over);
      el.removeEventListener("drop", drop);
    };
  }, []);
}

/** A button that opens the file chooser, so a file can be picked from the keyboard as well as with the mouse. */
export function FileButton({
  accept,
  onFile,
  className = "btn",
  style,
  children,
}: {
  accept: string;
  /** The chosen file. The input is cleared after, so choosing the same file again reads it again. */
  onFile: (file: File | undefined) => void;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        className={className}
        style={style}
        onClick={() => input.current?.click()}
      >
        {children}
      </button>
      <input
        ref={input}
        type="file"
        accept={accept}
        hidden
        onChange={(e) => {
          onFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </>
  );
}
