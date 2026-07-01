import React from "react";
import ReactDOM from "react-dom/client";
import 'antd/dist/reset.css';
import TabApp from "./App";

document.body.classList.add("tab-page");

ReactDOM.createRoot(document.getElementById("root")!).render(<TabApp />);
