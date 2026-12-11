// store.ts - yerel kayit: thread + olay (SQLite)
import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { Block } from "@sakai/protocol";

export type ThreadSatir = {
  id: string;
  title: string;
  project: string;
  summary: string;
  createdAt: number;
  updatedAt: number;
  count: number;
};

export type OlaySatir = {
  id: string;
  seq: number;
  role: string;
  kind: string;
  content: Block[];
  meta?: Record<string, unknown>;
  createdAt: number;
};

export type ThreadDetay = { thread: ThreadSatir; events: OlaySatir[] };

export type ProfilSatir = { id: string; ad: string; not: string; updatedAt: number };

type HamOlay = {
  id: string;
  seq: number;
  role: string;
  kind: string;
  content: string;
  meta: string | null;
  createdAt: number;
};

const SEMA = `
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS threads (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  project TEXT NOT NULL DEFAULT 'default',
  summary TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  thread_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  role TEXT NOT NULL,
  kind TEXT NOT NULL,
  content TEXT NOT NULL,
  meta TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS profiles (
  id TEXT PRIMARY KEY,
  ad TEXT NOT NULL,
  notlar TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS ix_events_thread ON events (thread_id, seq);
`;

const THREAD_KOLON = `
  t.id, t.title, t.project, t.summary,
  t.created_at AS createdAt, t.updated_at AS updatedAt,
  (SELECT COUNT(*) FROM events e WHERE e.thread_id = t.id) AS count
`;

export class Store {
  private db: Database;

  constructor(path: string) {
    mkdirSync(dirname(path), { recursive: true });
    this.db = new Database(path, { create: true });
    this.db.exec(SEMA);
  }

  threads(): ThreadSatir[] {
    return this.db
      .query(`SELECT ${THREAD_KOLON} FROM threads t ORDER BY t.updated_at DESC`)
      .all() as ThreadSatir[];
  }

  tek(id: string): ThreadSatir | null {
    return (this.db
      .query(`SELECT ${THREAD_KOLON} FROM threads t WHERE t.id = ?`)
      .get(id) ?? null) as ThreadSatir | null;
  }

  var(id: string): boolean {
    return !!this.tek(id);
  }

  ac(id: string): ThreadDetay | null {
    const thread = this.tek(id);
    if (!thread) return null;

    const ham = this.db
      .query(
        `SELECT id, seq, role, kind, content, meta, created_at AS createdAt
         FROM events WHERE thread_id = ? ORDER BY seq`,
      )
      .all(id) as HamOlay[];

    return {
      thread,
      events: ham.map((e) => ({
        id: e.id,
        seq: e.seq,
        role: e.role,
        kind: e.kind,
        content: JSON.parse(e.content) as Block[],
        ...(e.meta ? { meta: JSON.parse(e.meta) as Record<string, unknown> } : {}),
        createdAt: e.createdAt,
      })),
    };
  }

  olustur(title = "", project = "default"): ThreadSatir {
    const id = crypto.randomUUID();
    const now = Date.now();
    this.db
      .query(
        "INSERT INTO threads (id, title, project, summary, created_at, updated_at) VALUES (?, ?, ?, '', ?, ?)",
      )
      .run(id, title, project, now, now);
    return this.tek(id)!;
  }

  adlandir(id: string, title: string): boolean {
    const sonuc = this.db.query("UPDATE threads SET title = ? WHERE id = ?").run(title, id);
    return sonuc.changes > 0;
  }

  sil(id: string): boolean {
    this.db.query("DELETE FROM events WHERE thread_id = ?").run(id);
    const sonuc = this.db.query("DELETE FROM threads WHERE id = ?").run(id);
    return sonuc.changes > 0;
  }

  olayEkle(
    threadId: string,
    role: "user" | "assistant" | "tool",
    kind: "message" | "answer" | "tool",
    content: Block[],
    meta?: Record<string, unknown>,
  ): string {
    const now = Date.now();
    const n = this.db
      .query("SELECT COALESCE(MAX(seq), 0) AS n FROM events WHERE thread_id = ?")
      .get(threadId) as { n: number };

    const id = crypto.randomUUID();
    this.db
      .query(
        "INSERT INTO events (id, thread_id, seq, role, kind, content, meta, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .run(
        id,
        threadId,
        n.n + 1,
        role,
        kind,
        JSON.stringify(content),
        meta ? JSON.stringify(meta) : null,
        now,
      );

    this.db.query("UPDATE threads SET updated_at = ? WHERE id = ?").run(now, threadId);

    if (role === "user") {
      const metin = content
        .map((b) => (b.type === "text" ? b.text : ""))
        .join(" ")
        .trim()
        .slice(0, 40);
      if (metin) {
        this.db
          .query("UPDATE threads SET title = ? WHERE id = ? AND (title = '' OR title IS NULL)")
          .run(metin, threadId);
      }
    }

    return id;
  }

  profiller(): ProfilSatir[] {
    return this.db
      .query(
        "SELECT id, ad, notlar AS [not], updated_at AS updatedAt FROM profiles ORDER BY updated_at DESC",
      )
      .all() as ProfilSatir[];
  }

  profilKaydet(id: string | undefined, ad: string, not: string): ProfilSatir {
    const pid = (id ?? "").trim() || crypto.randomUUID().slice(0, 8);
    if (pid === "default") throw new Error("default profil degistirilemez");
    const now = Date.now();
    this.db
      .query(
        `INSERT INTO profiles (id, ad, notlar, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           ad = excluded.ad,
           notlar = excluded.notlar,
           updated_at = excluded.updated_at`,
      )
      .run(pid, ad.slice(0, 60), not, now, now);

    return this.db
      .query("SELECT id, ad, notlar AS [not], updated_at AS updatedAt FROM profiles WHERE id = ?")
      .get(pid) as ProfilSatir;
  }

  profilSil(id: string): boolean {
    if (id === "default") return false;
    return this.db.query("DELETE FROM profiles WHERE id = ?").run(id).changes > 0;
  }

  iceAktar(items: { title?: string; messages?: { role: string; content: Block[] }[] }[]): number {
    let sayi = 0;
    for (const it of items) {
      const t = this.olustur(it.title ?? "", "default");
      for (const m of it.messages ?? []) {
        const rol = m.role === "user" ? "user" : "assistant";
        this.olayEkle(t.id, rol, rol === "user" ? "message" : "answer", m.content);
        sayi++;
      }
    }
    return sayi;
  }
}
