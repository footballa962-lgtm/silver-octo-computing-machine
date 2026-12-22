import type { TraceRow } from '../types';

function stamp(at: number) {
  return new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function ActionTrace({ rows }: { rows: TraceRow[] }) {
  return (
    <section className="trace" data-testid="trace" aria-label="Action trace">
      <header>
        <span>Action trace</span>
        <span>{rows.length}</span>
      </header>
      <div className="trace-list">
        {rows.length === 0 && <p className="empty">No actions yet. Speak or type a command.</p>}
        {rows.map((row) => (
          <div className="trace-row" data-testid="trace-row" key={row.id}>
            <time dateTime={new Date(row.at).toISOString()}>{stamp(row.at)}</time>
            <span className={`badge ${row.status}`}>{row.status}</span>
            <span>{row.label}</span>
            {row.detail ? <small>{row.detail}</small> : null}
          </div>
        ))}
      </div>
    </section>
  );
}
