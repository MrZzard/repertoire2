import {
  type ButtonHTMLAttributes,
  type CSSProperties,
  type ReactNode,
  useId,
} from "react";

type ChipProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> & {
  /** Given for a chip that toggles: it then says whether it is pressed. */
  on?: boolean;
};

/** A small pill button (DESIGN.md `chip`, `chip-on`). With `on`, a toggle that says whether it is pressed. */
export function Chip({ on, className, ...rest }: ChipProps) {
  return (
    <button
      type="button"
      className={["chip", on && "on", className].filter(Boolean).join(" ")}
      aria-pressed={on}
      {...rest}
    />
  );
}

interface GroupProps {
  /** What the chips choose. Read out for the group; shown only with `labelClassName`. */
  label: ReactNode;
  /** Shows the label as the group's first item, with this class (`field-label`: on its own line above the chips). */
  labelClassName?: string;
  /** The group's layout, such as `row wrap` or `filter-row`. */
  className?: string;
  style?: CSSProperties;
}

/** Chips that belong together, named for assistive technologies by their label. */
export function ChipGroup({
  label,
  labelClassName,
  className,
  style,
  children,
}: GroupProps & { children: ReactNode }) {
  return (
    <fieldset className={`chip-group ${className ?? ""}`} style={style}>
      <legend className={labelClassName ?? "sr-only"}>{label}</legend>
      {children}
    </fieldset>
  );
}

export interface ChipOption<T> {
  value: T;
  label: ReactNode;
  title?: string;
}

/** Chips that choose one of several: native radio buttons drawn as chips, so arrows move the choice and the chosen
 *  chip is announced as checked. `after` follows the chips inside the group (such as "of games"). */
export function ChipChoice<T extends string | number>({
  options,
  value,
  onChange,
  after,
  ...group
}: GroupProps & {
  options: readonly ChipOption<T>[];
  value: T;
  onChange: (value: T) => void;
  after?: ReactNode;
}) {
  const name = useId();
  return (
    <ChipGroup {...group}>
      {options.map((o) => (
        <label
          key={o.value}
          className={`chip ${o.value === value ? "on" : ""}`}
          title={o.title}
        >
          <input
            type="radio"
            className="choice-input"
            name={name}
            checked={o.value === value}
            onChange={() => onChange(o.value)}
          />
          {o.label}
        </label>
      ))}
      {after}
    </ChipGroup>
  );
}
