import Fastify from "fastify";
import cors from "@fastify/cors";
import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

type CreateProjectBody = {
  id?: string;
  name?: string;
  document?: unknown;
};

type UpdateProjectBody = {
  name?: string;
  document?: unknown;
};

type ProjectRow = {
  id: string;
  name: string;
  document_json: string;
  created_at: number;
  updated_at: number;
};

const port = Number(process.env.PORT ?? 8787);
const databasePath = resolve(process.env.DATABASE_PATH ?? "./data/studio.sqlite");
mkdirSync(dirname(databasePath), { recursive: true });

const database = new Database(databasePath);
database.pragma("journal_mode = WAL");
database.exec([
  "CREATE TABLE IF NOT EXISTS projects (",
  "  id TEXT PRIMARY KEY,",
  "  name TEXT NOT NULL,",
  "  document_json TEXT NOT NULL,",
  "  created_at INTEGER NOT NULL,",
  "  updated_at INTEGER NOT NULL",
  ")"
].join("\n"));

const app = Fastify({
  logger: true,
  bodyLimit: 50 * 1024 * 1024
});

await app.register(cors, { origin: true });

app.get("/api/health", async () => ({
  status: "ok",
  service: "creator-board-api"
}));

app.get("/api/projects", async () => database.prepare(
  "SELECT id, name, created_at AS createdAt, updated_at AS updatedAt FROM projects ORDER BY updated_at DESC"
).all());

app.get<{ Params: { id: string } }>("/api/projects/:id", async (request, reply) => {
  const project = database.prepare(
    "SELECT id, name, document_json, created_at, updated_at FROM projects WHERE id = ?"
  ).get(request.params.id) as ProjectRow | undefined;

  if (!project) return reply.code(404).send({ error: "Project not found" });

  return {
    id: project.id,
    name: project.name,
    document: JSON.parse(project.document_json) as unknown,
    createdAt: project.created_at,
    updatedAt: project.updated_at
  };
});

app.post<{ Body: CreateProjectBody }>("/api/projects", async (request, reply) => {
  const body = request.body;

  if (
    !body ||
    typeof body.id !== "string" ||
    body.id.length === 0 ||
    typeof body.name !== "string" ||
    body.name.trim().length === 0 ||
    body.name.length > 120 ||
    typeof body.document === "undefined"
  ) {
    return reply.code(400).send({ error: "A valid id, name (1–120 characters), and document are required." });
  }

  let documentJson: string;
  try {
    documentJson = JSON.stringify(body.document);
  } catch {
    return reply.code(400).send({ error: "The project document must be valid JSON data." });
  }

  if (typeof documentJson !== "string") {
    return reply.code(400).send({ error: "The project document must be JSON serializable." });
  }

  const now = Date.now();

  try {
    database.prepare(
      "INSERT INTO projects (id, name, document_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?)"
    ).run(body.id, body.name.trim(), documentJson, now, now);
  } catch (error) {
    if (error instanceof Error && error.message.includes("UNIQUE constraint failed")) {
      return reply.code(409).send({ error: "A project with this id already exists." });
    }
    throw error;
  }

  return reply.code(201).send({
    id: body.id,
    name: body.name.trim(),
    createdAt: now,
    updatedAt: now
  });
});

app.put<{ Params: { id: string }; Body: UpdateProjectBody }>("/api/projects/:id", async (request, reply) => {
  const current = database.prepare(
    "SELECT id, name, document_json, created_at, updated_at FROM projects WHERE id = ?"
  ).get(request.params.id) as ProjectRow | undefined;

  if (!current) return reply.code(404).send({ error: "Project not found" });

  const nextName = request.body?.name ?? current.name;
  if (typeof nextName !== "string" || nextName.trim().length === 0 || nextName.length > 120) {
    return reply.code(400).send({ error: "Project name must contain 1–120 characters." });
  }

  let documentJson = current.document_json;
  if (typeof request.body?.document !== "undefined") {
    try {
      const serialized = JSON.stringify(request.body.document);
      if (typeof serialized !== "string") {
        return reply.code(400).send({ error: "The project document must be JSON serializable." });
      }
      documentJson = serialized;
    } catch {
      return reply.code(400).send({ error: "The project document must be valid JSON data." });
    }
  }

  const now = Date.now();
  database.prepare(
    "UPDATE projects SET name = ?, document_json = ?, updated_at = ? WHERE id = ?"
  ).run(nextName.trim(), documentJson, now, request.params.id);

  return {
    id: request.params.id,
    name: nextName.trim(),
    updatedAt: now
  };
});

app.delete<{ Params: { id: string } }>("/api/projects/:id", async (request, reply) => {
  const result = database.prepare("DELETE FROM projects WHERE id = ?").run(request.params.id);
  if (result.changes === 0) return reply.code(404).send({ error: "Project not found" });
  return { deleted: true };
});

await app.listen({ port, host: "0.0.0.0" });
