import type { CSSProperties } from "react";
import { Panel } from "./Panel";
import { useConfig, useConnected } from "./store";

export function App() {
  const config = useConfig();
  const connected = useConnected();

  if (!config) return <div className="boot">Connecting…</div>;

  const { columns, rows, gap } = config.grid;
  const style = { "--cols": columns, "--rows": rows, "--gap": `${gap}px` } as CSSProperties;

  return (
    <main className="grid" style={style}>
      {config.widgets.map((instance) => (
        <Panel key={instance.id} instance={instance} />
      ))}
      {!connected && <div className="offline" title="Lost connection to the dashboard server" />}
    </main>
  );
}
