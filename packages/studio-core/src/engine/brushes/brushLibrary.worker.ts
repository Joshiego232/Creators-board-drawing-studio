import { generateDefaultBrushLibrary } from "./defaultLibrary";

const workerScope = self as unknown as DedicatedWorkerGlobalScope;

workerScope.addEventListener("message", () => {
  try {
    const brushes = generateDefaultBrushLibrary();
    const transferables: Transferable[] = [];

    for (const brush of brushes) {
      transferables.push(
        brush.shape.rgba.buffer as ArrayBuffer,
        brush.grain.rgba.buffer as ArrayBuffer
      );
    }

    workerScope.postMessage({ type: "success", brushes }, transferables);
  } catch (error) {
    workerScope.postMessage({
      type: "error",
      message: error instanceof Error ? error.message : "Brush generation failed."
    });
  }
});
