import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createClient, type Client } from "@libsql/client";
import pg from "pg";
import { isPublishedHost } from "./config";

export type OrderStatus =
  | "preview"
  | "pending_payment"
  | "paid"
  | "generating"
  | "delivered"
  | "failed"
  | "refunded";

export type OrderRecord = {
  id: string;
  status: OrderStatus;
  feedback: string;
  projectContext: string;
  previewJson: string;
  reportJson: string | null;
  markdown: string | null;
  pdfBase64: string | null;
  stripeSessionId: string | null;
  paymentIntentId: string | null;
  checkoutIdempotencyKey: string | null;
  customerEmail: string | null;
  downloadTokenHash: string | null;
  generationError: string | null;
  generationAttempts: number;
  createdAt: string;
  paidAt: string | null;
  deliveredAt: string | null;
  refundedAt: string | null;
};

type QueryResult = Record<string, unknown>[];

type DbClient = {
  query: (sql: string, params?: unknown[]) => Promise<QueryResult>;
  exec: (sql: string) => Promise<void>;
};

const cache = globalThis as unknown as {
  clientReviewDb?: Promise<DbClient>;
};

function toPg(sql: string): string {
  return sql;
}

function toSqlite(sql: string, params: unknown[]): { sql: string; args: unknown[] } {
  const args: unknown[] = [];
  const converted = sql.replace(/\$(\d+)/g, (_, index: string) => {
    args.push(params[Number(index) - 1]);
    return "?";
  });
  return { sql: converted, args };
}

async function startPostgres(url: string): Promise<DbClient> {
  const pool = new pg.Pool({ connectionString: url, max: 5 });
  return {
    async query(sql, params = []) {
      const result = await pool.query(toPg(sql), params);
      return result.rows as QueryResult;
    },
    async exec(sql) {
      await pool.query(sql);
    },
  };
}

async function startLibsql(url: string, authToken?: string): Promise<DbClient> {
  const client: Client = createClient({ url, authToken });
  return {
    async query(sql, params = []) {
      const converted = toSqlite(sql, params);
      const result = await client.execute({ sql: converted.sql, args: converted.args as never[] });
      return result.rows.map((row) => ({ ...row })) as QueryResult;
    },
    async exec(sql) {
      await client.executeMultiple(sql);
    },
  };
}

async function startSqlite(): Promise<DbClient> {
  const published = isPublishedHost();
  const building =
    process.env.npm_lifecycle_event === "build" ||
    process.env.NEXT_PHASE === "phase-production-build";
  if (published && !building) {
    throw new Error("DATABASE_URL is not set: declare the database in cursor-app.json and publish again");
  }
  const file =
    process.env.NODE_ENV === "production" && !process.env.CLIENTREVIEW_SQLITE_PATH
      ? ":memory:"
      : process.env.CLIENTREVIEW_SQLITE_PATH || join(process.cwd(), ".data", "clientreview.db");
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
  return startLibsql(`file:${file}`);
}

async function applySchema(db: DbClient): Promise<void> {
  const sql = readFileSync(join(process.cwd(), "migrations", "001_init.sql"), "utf8");
  await db.exec(sql);
}

async function connect(): Promise<DbClient> {
  const turso = process.env.TURSO_DATABASE_URL?.trim();
  const databaseUrl = process.env.DATABASE_URL?.trim();
  let db: DbClient;
  if (turso) {
    db = await startLibsql(turso, process.env.TURSO_AUTH_TOKEN?.trim());
  } else if (databaseUrl) {
    db = await startPostgres(databaseUrl);
  } else {
    db = await startSqlite();
  }
  if (!databaseUrl || turso) {
    await applySchema(db);
  } else {
    await applySchema(db);
  }
  return db;
}

export async function db(): Promise<DbClient> {
  cache.clientReviewDb ??= connect().catch((error: unknown) => {
    cache.clientReviewDb = undefined;
    throw error;
  });
  return cache.clientReviewDb;
}

export async function resetDbForTests(): Promise<void> {
  cache.clientReviewDb = undefined;
}

function mapOrder(row: Record<string, unknown>): OrderRecord {
  return {
    id: String(row.id),
    status: String(row.status) as OrderStatus,
    feedback: String(row.feedback),
    projectContext: String(row.project_context ?? ""),
    previewJson: String(row.preview_json),
    reportJson: row.report_json == null ? null : String(row.report_json),
    markdown: row.markdown == null ? null : String(row.markdown),
    pdfBase64: row.pdf_base64 == null ? null : String(row.pdf_base64),
    stripeSessionId: row.stripe_session_id == null ? null : String(row.stripe_session_id),
    paymentIntentId: row.payment_intent_id == null ? null : String(row.payment_intent_id),
    checkoutIdempotencyKey:
      row.checkout_idempotency_key == null ? null : String(row.checkout_idempotency_key),
    customerEmail: row.customer_email == null ? null : String(row.customer_email),
    downloadTokenHash: row.download_token_hash == null ? null : String(row.download_token_hash),
    generationError: row.generation_error == null ? null : String(row.generation_error),
    generationAttempts: Number(row.generation_attempts ?? 0),
    createdAt: String(row.created_at),
    paidAt: row.paid_at == null ? null : String(row.paid_at),
    deliveredAt: row.delivered_at == null ? null : String(row.delivered_at),
    refundedAt: row.refunded_at == null ? null : String(row.refunded_at),
  };
}

export async function insertOrder(order: {
  id: string;
  feedback: string;
  projectContext: string;
  previewJson: string;
}): Promise<void> {
  const client = await db();
  await client.query(
    `INSERT INTO orders (id, status, feedback, project_context, preview_json, created_at)
     VALUES ($1, 'preview', $2, $3, $4, $5)`,
    [order.id, order.feedback, order.projectContext, order.previewJson, new Date().toISOString()],
  );
}

export async function getOrder(id: string): Promise<OrderRecord | null> {
  const client = await db();
  const rows = await client.query(`SELECT * FROM orders WHERE id = $1`, [id]);
  return rows[0] ? mapOrder(rows[0]) : null;
}

export async function getOrderBySession(sessionId: string): Promise<OrderRecord | null> {
  const client = await db();
  const rows = await client.query(`SELECT * FROM orders WHERE stripe_session_id = $1`, [sessionId]);
  return rows[0] ? mapOrder(rows[0]) : null;
}

export async function getOrderByPaymentIntent(paymentIntentId: string): Promise<OrderRecord | null> {
  const client = await db();
  const rows = await client.query(`SELECT * FROM orders WHERE payment_intent_id = $1`, [paymentIntentId]);
  return rows[0] ? mapOrder(rows[0]) : null;
}

export async function markPendingPayment(
  id: string,
  sessionId: string,
  idempotencyKey: string,
): Promise<void> {
  const client = await db();
  await client.query(
    `UPDATE orders
     SET status = CASE WHEN status IN ('preview', 'pending_payment') THEN 'pending_payment' ELSE status END,
         stripe_session_id = $2,
         checkout_idempotency_key = $3
     WHERE id = $1`,
    [id, sessionId, idempotencyKey],
  );
}

export async function markPaid(
  id: string,
  email: string | null,
  paymentIntentId: string | null = null,
): Promise<OrderRecord | null> {
  const client = await db();
  await client.query(
    `UPDATE orders
     SET status = CASE WHEN status IN ('refunded', 'delivered', 'generating') THEN status ELSE 'paid' END,
         paid_at = COALESCE(paid_at, $2),
         customer_email = COALESCE($3, customer_email),
         payment_intent_id = COALESCE($4, payment_intent_id)
     WHERE id = $1 AND status <> 'refunded'`,
    [id, new Date().toISOString(), email, paymentIntentId],
  );
  return getOrder(id);
}

export async function claimGeneration(id: string): Promise<boolean> {
  const client = await db();
  const rows = await client.query(
    `UPDATE orders
     SET status = 'generating',
         generation_attempts = generation_attempts + 1,
         generation_error = NULL
     WHERE id = $1 AND status IN ('paid', 'failed')
     RETURNING id`,
    [id],
  );
  return rows.length > 0;
}

export async function rotateDownloadToken(id: string, downloadTokenHash: string): Promise<void> {
  const client = await db();
  await client.query(
    `UPDATE orders SET download_token_hash = $2 WHERE id = $1 AND status = 'delivered'`,
    [id, downloadTokenHash],
  );
}

export async function saveDelivery(input: {
  id: string;
  reportJson: string;
  markdown: string;
  pdfBase64: string;
  downloadTokenHash: string;
}): Promise<void> {
  const client = await db();
  await client.query(
    `UPDATE orders
     SET status = 'delivered',
         report_json = $2,
         markdown = $3,
         pdf_base64 = $4,
         download_token_hash = $5,
         delivered_at = $6,
         generation_error = NULL
     WHERE id = $1 AND status = 'generating'`,
    [
      input.id,
      input.reportJson,
      input.markdown,
      input.pdfBase64,
      input.downloadTokenHash,
      new Date().toISOString(),
    ],
  );
}

export async function markGenerationFailed(id: string, error: string): Promise<void> {
  const client = await db();
  await client.query(
    `UPDATE orders
     SET status = 'failed', generation_error = $2
     WHERE id = $1 AND status = 'generating'`,
    [id, error.slice(0, 500)],
  );
}

export async function markRefunded(id: string): Promise<void> {
  const client = await db();
  await client.query(
    `UPDATE orders
     SET status = 'refunded', refunded_at = $2, markdown = NULL, pdf_base64 = NULL, report_json = NULL
     WHERE id = $1`,
    [id, new Date().toISOString()],
  );
}

export async function rememberEvent(id: string): Promise<boolean> {
  const client = await db();
  try {
    await client.query(`INSERT INTO webhook_events (id, processed_at) VALUES ($1, $2)`, [
      id,
      new Date().toISOString(),
    ]);
    return true;
  } catch {
    return false;
  }
}

export async function getSecret(name: string): Promise<string | null> {
  const client = await db();
  const rows = await client.query(`SELECT value FROM app_secrets WHERE name = $1`, [name]);
  return rows[0] ? String(rows[0].value) : null;
}

export async function setSecret(name: string, value: string): Promise<void> {
  const client = await db();
  await client.query(
    `INSERT INTO app_secrets (name, value) VALUES ($1, $2)
     ON CONFLICT (name) DO NOTHING`,
    [name, value],
  );
}
