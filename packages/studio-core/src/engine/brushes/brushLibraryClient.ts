import type { BrushPreset } from "../../types/studio";
import { generateDefaultBrushLibrary } from "./defaultLibrary";

type WorkerResponse =
  | { type: "success"; brushes: BrushPreset[] }
  | { type: "error"; message: string };

export function loadBrushLibrary(): Promise<BrushPreset[]> {
  return new Promise((resolve, reject) => {
    let worker: Worker;

    try {
      worker = new Worker(
        new URL("./brushLibrary.worker.ts", import.meta.url),
        { type: "module", name: "creator-board-brush-library" }
      );
    } catch {
      try {
        resolve(generateDefaultBrushLibrary());
      } catch (error) {
        reject(error);
      }
      return;
    }

    let finished = false;

    const finishWithFallback = () => {
      if (finished) return;
      finished = true;
      worker.terminate();

      try {
        resolve(generateDefaultBrushLibrary());
      } catch (error) {
        reject(error);
      }
    };

    worker.addEventListener("message", (event: MessageEvent<WorkerResponse>) => {
      if (finished) return;

      if (event.data?.type === "success" && Array.isArray(event.data.brushes) && event.data.brushes.length === 105) {
        finished = true;
        worker.terminate();
        resolve(event.data.brushes);
        return;
      }

      finishWithFallback();
    }, { once: true });

    worker.addEventListener("error", finishWithFallback, { once: true });
    worker.addEventListener("messageerror", finishWithFallback, { once: true });
    worker.postMessage({ type: "generate" });
  });
}
