export function ChipGroup({ options, value, onChange }) {
  return (
    <div className="dlg-chips">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={'dlg-chip' + (o.value === value ? ' on' : '')}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
