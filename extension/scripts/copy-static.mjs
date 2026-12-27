import { cpSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
mkdirSync(`${root}/dist`, { recursive: true });
cpSync(`${root}/static`, `${root}/dist`, { recursive: true });
console.log("extension built to extension/dist (load it unpacked from chrome://extensions)");
