import type { CSSProperties, ReactNode, Ref } from "react";
import type { Layout } from "../shared/layout";
import { Panel } from "./Panel";

/** The dashboard grid: one panel per widget. `children` are extra grid items, e.g. the editor's handles. */
export function Grid(props: {
  layout: Layout;
  className?: string;
  gridRef?: Ref<HTMLElement>;
  children?: ReactNode;
}) {
  const { columns, rows, gap } = props.layout.grid;
  const style = { "--cols": columns, "--rows": rows, "--gap": `${gap}px` } as CSSProperties;
  return (
    <main ref={props.gridRef} className={props.className ? `grid ${props.className}` : "grid"} style={style}>
      {props.layout.widgets.map((instance) => (
        <Panel key={instance.id} instance={instance} />
      ))}
      {props.children}
    </main>
  );
}
