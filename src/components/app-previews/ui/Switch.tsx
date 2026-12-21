interface SwitchProps {
    checked: boolean;
    onChange: (checked: boolean) => void;
    label: string;
    /** Track colour while on. */
    color: string;
    offColor?: string;
}

const Switch = ({ checked, onChange, label, color, offColor = "rgba(255,255,255,.16)" }: SwitchProps) => (
    <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className="relative h-[28px] w-[48px] shrink-0 rounded-full transition-colors duration-200"
        style={{ background: checked ? color : offColor }}
    >
        <span
            className="absolute left-[3px] top-[3px] size-[22px] rounded-full bg-white shadow transition-transform duration-200"
            style={{ transform: `translateX(${checked ? 20 : 0}px)` }}
        />
    </button>
);

export default Switch;
