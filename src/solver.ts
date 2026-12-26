import Cube from "cubejs";
import { plan } from "./cube.ts";
self.onmessage = ({ data }) => {
  try {
    Cube.initSolver();
    self.postMessage(plan(data));
  } catch {
    self.postMessage(null);
  }
};
