import { useEffect, useRef, useState } from "react";
import {
  BRUSH_CATEGORIES,
  BrushEngine,
  loadBrushLibrary,
  type BrushPreset,
  type StudioDocument
} from "@studio/core";

interface ProjectSummary {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
}

interface SavedProject {
  format: "creators-board-project";
  version: 1;
  document: StudioDocument;
  canvasDataUrl: string;
  brush: { id: string; size: number; opacity: number; color: string } | null;
}

function createId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "project-" + Date.now().toString(36);
}

async function readError(response: Response): Promise<string> {
  try {
    const payload = await response.json() as { error?: string };
    return payload.error ?? "Request failed with status " + response.status;
  } catch {
    return "Request failed with status " + response.status;
  }
}

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<BrushEngine | null>(null);
  const projectIdRef = useRef<string | null>(null);
  const createdAtRef = useRef(Date.now());

  const [library, setLibrary] = useState<BrushPreset[]>([]);
  const [brush, setBrush] = useState<BrushPreset | null>(null);
  const [size, setSize] = useState(24);
  const [opacity, setOpacity] = useState(1);
  const [color, setColor] = useState("#202020");
  const [projectName, setProjectName] = useState("Untitled artwork");
  const [status, setStatus] = useState("Starting graphics engine");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    try {
      const engine = new BrushEngine(canvas);
      engineRef.current = engine;
      setStatus("WebGL2 ready");

      const resize = () => engine.resize();
      const observer = new ResizeObserver(resize);
      if (canvas.parentElement) observer.observe(canvas.parentElement);
      window.addEventListener("resize", resize);

      return () => {
        observer.disconnect();
        window.removeEventListener("resize", resize);
        engine.dispose();
        engineRef.current = null;
      };
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Graphics engine unavailable");
    }
  }, []);

  useEffect(() => {
    let active = true;

    loadBrushLibrary()
      .then((brushes) => {
        if (!active) return;
        setLibrary(brushes);
        setBrush(brushes[0] ?? null);
        setStatus("WebGL2 ready · " + brushes.length + " brushes loaded");
      })
      .catch((error: unknown) => {
        if (!active) return;
        setStatus(error instanceof Error ? error.message : "Brush library failed to load");
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!brush) return;
    engineRef.current?.setBrush({ ...brush, size, opacity, color });
  }, [brush, size, opacity, color]);

  const saveProject = async () => {
    const engine = engineRef.current;
    if (!engine || !brush || busy) return;

    setBusy(true);
    setStatus("Saving project…");

    try {
      const id = projectIdRef.current ?? createId();
      const now = Date.now();
      const rasterLayerId = "layer-" + id;
      const document: StudioDocument = {
        id,
        name: projectName.trim() || "Untitled artwork",
        width: canvasRef.current?.width ?? 1,
        height: canvasRef.current?.height ?? 1,
        resolution: Math.min(window.devicePixelRatio || 1, 2),
        colorSpace: "srgb",
        layers: [{
          id: rasterLayerId,
          name: "Layer 1",
          type: "raster",
          visible: true,
          locked: false,
          opacity: 1,
          blendMode: "normal",
          parentId: null,
          order: 0,
          clippingMaskId: null,
          alphaLocked: false,
          width: canvasRef.current?.width ?? 1,
          height: canvasRef.current?.height ?? 1,
          pixelAssetId: null
        }],
        activeLayerId: rasterLayerId,
        createdAt: createdAtRef.current,
        updatedAt: now,
        schemaVersion: 1
      };

      const snapshot: SavedProject = {
        format: "creators-board-project",
        version: 1,
        document,
        canvasDataUrl: engine.exportDataUrl(),
        brush: { id: brush.id, size, opacity, color }
      };

      const isUpdate = projectIdRef.current !== null;
      const response = await fetch(isUpdate ? "/api/projects/" + encodeURIComponent(id) : "/api/projects", {
        method: isUpdate ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isUpdate
          ? { name: document.name, document: snapshot }
          : { id, name: document.name, document: snapshot })
      });

      if (!response.ok) throw new Error(await readError(response));
      projectIdRef.current = id;
      setProjectName(document.name);
      setStatus("Saved · " + new Date(now).toLocaleTimeString());
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not save project");
    } finally {
      setBusy(false);
    }
  };

  const loadLatestProject = async () => {
    if (busy || !engineRef.current) return;

    setBusy(true);
    setStatus("Looking for saved projects…");

    try {
      const listResponse = await fetch("/api/projects");
      if (!listResponse.ok) throw new Error(await readError(listResponse));
      const projects = await listResponse.json() as ProjectSummary[];
      const latest = [...projects].sort((a, b) => b.updatedAt - a.updatedAt)[0];

      if (!latest) {
        setStatus("No saved projects yet");
        return;
      }

      const detailResponse = await fetch("/api/projects/" + encodeURIComponent(latest.id));
      if (!detailResponse.ok) throw new Error(await readError(detailResponse));
      const payload = await detailResponse.json() as { document: unknown };
      const stored = typeof payload.document === "string"
        ? JSON.parse(payload.document) as SavedProject
        : payload.document as SavedProject;

      if (stored?.format !== "creators-board-project" || !stored.canvasDataUrl || !stored.document) {
        throw new Error("This saved project has an unsupported format.");
      }

      await engineRef.current.loadImage(stored.canvasDataUrl);
      projectIdRef.current = latest.id;
      createdAtRef.current = stored.document.createdAt ?? Date.now();
      setProjectName(stored.document.name || latest.name);

      if (stored.brush) {
        const savedBrush = library.find((item) => item.id === stored.brush?.id);
        if (savedBrush) setBrush(savedBrush);
        setSize(stored.brush.size);
        setOpacity(stored.brush.opacity);
        setColor(stored.brush.color);
      }

      setStatus("Loaded · " + latest.name);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not load project");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="app">
      <header>
        <div className="brand">
          <b>CB</b>
          <span>
            <strong>CREATOR'S BOARD</strong>
            <small>HYBRID DRAWING STUDIO</small>
          </span>
        </div>
        <span className="status">{status}</span>
        <input
          className="project-name"
          aria-label="Project name"
          value={projectName}
          onChange={(event) => setProjectName(event.target.value)}
          maxLength={120}
        />
        <button disabled={busy || !brush} onClick={saveProject}>Save project</button>
        <button disabled={busy || !brush} onClick={loadLatestProject}>Load latest</button>
        <button onClick={() => engineRef.current?.clear()}>Clear canvas</button>
      </header>

      <div className="layout">
        <aside>
          <h2>Brush Library</h2>
          {BRUSH_CATEGORIES.map((category) => (
            <section key={category.category}>
              <h3>{category.category}<small>{category.count}</small></h3>
              {library.filter((item) => item.category === category.category).map((item) => (
                <button
                  className={brush?.id === item.id ? "brush active" : "brush"}
                  key={item.id}
                  onClick={() => setBrush(item)}
                >
                  {item.name}
                </button>
              ))}
            </section>
          ))}
        </aside>

        <article>
          <nav>
            <label>Size <b>{size}px</b>
              <input type="range" min="1" max="160" value={size} onChange={(event) => setSize(Number(event.target.value))} />
            </label>
            <label>Opacity <b>{Math.round(opacity * 100)}%</b>
              <input type="range" min=".05" max="1" step=".05" value={opacity} onChange={(event) => setOpacity(Number(event.target.value))} />
            </label>
            <label>Color
              <input type="color" value={color} onChange={(event) => setColor(event.target.value)} />
            </label>
            <strong>{brush?.name ?? "Loading brushes…"}</strong>
          </nav>

          <div className="canvas">
            <canvas
              ref={canvasRef}
              onPointerDown={(event) => engineRef.current?.begin(event.nativeEvent)}
              onPointerMove={(event) => engineRef.current?.move(event.nativeEvent)}
              onPointerUp={(event) => engineRef.current?.end(event.nativeEvent)}
              onPointerCancel={(event) => engineRef.current?.cancel(event.nativeEvent)}
            />
          </div>

          <footer>
            <span>{projectName}</span>
            <span>Raster workspace · 2D</span>
          </footer>
        </article>
      </div>
    </main>
  );
}
