import {
  MongoClient,
  Db,
  ObjectId,
  Document,
  type MongoClientOptions,
} from 'mongodb';

if (!process.env.MONGODB_URI) {
  throw new Error('Please add your MongoDB URI to .env');
}

const uri = process.env.MONGODB_URI;

function parseIntEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw == null || raw === '') return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Defaults tuned for Atlas M0 (free): low connection count, short-lived idle
 * sockets on Vercel serverless, and longer handshakes when the cluster is cold.
 * Override via MONGODB_* env vars if you upgrade the cluster.
 */
function buildMongoOptions(): MongoClientOptions {
  return {
    maxPoolSize: parseIntEnv('MONGODB_MAX_POOL_SIZE', 5),
    minPoolSize: parseIntEnv('MONGODB_MIN_POOL_SIZE', 0),
    maxIdleTimeMS: parseIntEnv('MONGODB_MAX_IDLE_MS', 60_000),
    connectTimeoutMS: parseIntEnv('MONGODB_CONNECT_TIMEOUT_MS', 20_000),
    serverSelectionTimeoutMS: parseIntEnv(
      'MONGODB_SERVER_SELECTION_TIMEOUT_MS',
      20_000,
    ),
    retryWrites: true,
    retryReads: true,
  };
}

function isRetryableConnectionError(err: unknown): boolean {
  if (err && typeof err === 'object' && 'errorLabelSet' in err) {
    const labels = (err as { errorLabelSet?: Set<string> }).errorLabelSet;
    if (labels?.has?.('RetryableError')) return true;
  }
  const name =
    err && typeof err === 'object' && 'name' in err
      ? String((err as { name: string }).name)
      : '';
  return /MongoNetwork|MongoServerSelection|Timeout/i.test(name);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function connectWithRetry(): Promise<MongoClient> {
  const options = buildMongoOptions();
  const maxAttempts = Math.max(1, parseIntEnv('MONGODB_CONNECT_RETRIES', 3));

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const client = new MongoClient(uri, options);
      await client.connect();
      return client;
    } catch (err) {
      if (attempt < maxAttempts - 1 && isRetryableConnectionError(err)) {
        await sleep(500 * 2 ** attempt);
        continue;
      }
      throw err;
    }
  }

  throw new Error('MongoDB connect failed after retries');
}

declare global {
  // eslint-disable-next-line no-var -- module-level cache for Next.js HMR / serverless warm instances
  var _mongoClientPromise: Promise<MongoClient> | undefined;
}

function getMongoClientPromise(): Promise<MongoClient> {
  if (!global._mongoClientPromise) {
    global._mongoClientPromise = connectWithRetry().catch((err) => {
      global._mongoClientPromise = undefined;
      throw err;
    });
  }
  return global._mongoClientPromise;
}

const clientPromise = getMongoClientPromise();

export async function getDb(): Promise<Db> {
  const client = await getMongoClientPromise();
  const dbName = process.env.MONGODB_DB || 'taskboard';
  return client.db(dbName);
}

export class BaseRepository<T extends Document> {
  constructor(protected collectionName: string) {}

  protected async ensureCollection() {
    const db = await getDb();
    return db.collection<T>(this.collectionName);
  }

  protected toObjectId(id: string) {
    return new ObjectId(id);
  }
}

export default clientPromise;
