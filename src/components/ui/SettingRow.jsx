export function SettingGroup({ title, children }) {
  return (
    <div className="group">
      <div className="g-head">{title}</div>
      {children}
    </div>
  );
}

export function SettingRow({ label, value, ok, onClick }) {
  return (
    <div className="row" onClick={onClick}>
      <span className="k">{label}</span>
      {value != null && <span className={'v' + (ok ? ' ok' : '')}>{value}</span>}
      <span className="chev">›</span>
    </div>
  );
}
