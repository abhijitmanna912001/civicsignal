// Writes dist/src/package.json next to the compiled Receiver entry: the Gateway expects a
// package.json beside the hosted module (INTEGRATION_PROOF.md 6.1). Its name becomes part of the
// generated Graft package name. Dependencies resolve from services/api/node_modules.
import { readFileSync, writeFileSync } from "node:fs";

const root = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const receiver = {
  name: "civicsignal-public-api",
  version: root.version,
  private: true,
  type: "commonjs",
  main: "receiver.js",
  dependencies: root.dependencies,
};
writeFileSync(new URL("../dist/src/package.json", import.meta.url), JSON.stringify(receiver, null, 2) + "\n");
console.log("wrote dist/src/package.json");
