interface CloudflareEnv {
  DB: D1Database;
  FILES?: R2Bucket;
  FILES_KV?: KVNamespace;
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL?: string;
  CNIC_KEY: string;
}
