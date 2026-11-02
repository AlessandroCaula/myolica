import { render } from "react-dom";
import { App } from "./App";
import { screenQuery } from "./screen";
import { connect } from "./store";
import { startTheme } from "./theme";

startTheme();
connect(screenQuery());
render(<App />, document.getElementById("root")!);
