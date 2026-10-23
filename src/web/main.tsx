import { render } from "react-dom";
import { App } from "./App";
import { connect } from "./store";

connect();
render(<App />, document.getElementById("root")!);
