import { Worker } from "node:worker_threads";
import { expect, it } from "vitest";
import { renderMarkdown } from "./renderMarkdown";

it("procesa sin bloquearse líneas indentadas que no son encabezados ni citas", async () => {
  const worker = new Worker(`
    const { parentPort, workerData } = require('node:worker_threads');
    import('happy-dom').then(({ Window }) => {
      global.document = new Window().document;
      const render = eval('(' + workerData + ')');
      const result = render('    # texto\n    > cita');
      parentPort.postMessage(result.textContent);
    });
  `.replace("'    # texto\n    > cita'", JSON.stringify("    # texto\n    > cita")), { eval: true, workerData: renderMarkdown.toString() });
  const result = await new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => { void worker.terminate(); reject(new Error("El renderizado se bloqueó")); }, 1500);
    worker.once("message", (value: string) => { clearTimeout(timer); void worker.terminate(); resolve(value); });
    worker.once("error", (error) => { clearTimeout(timer); reject(error); });
  });
  expect(result).toContain("# texto");
});
