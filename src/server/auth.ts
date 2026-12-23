import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { hashPassword, verifyPassword } from "./crypto";
import * as s from "./db/schema";
import type { Orm } from "./db/tenant-db";

/* Built per request because D1 and the secrets only exist on the request's env. Sign-up stays off:
 * accounts are created by school registration and by an owner adding a user, each inside its own batch. */
export const makeAuth = (orm: Orm, env: Pick<CloudflareEnv, "BETTER_AUTH_SECRET">, origin: string) =>
  betterAuth({
    database: drizzleAdapter(orm, { provider: "sqlite", schema: { user: s.user, session: s.session, account: s.account, verification: s.verification, rateLimit: s.rateLimit } }),
    secret: env.BETTER_AUTH_SECRET, baseURL: origin, trustedOrigins: [origin],
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 10, password: { hash: hashPassword, verify: verifyPassword } },
    user: { additionalFields: { platformRole: { type: "string", required: false, input: false } } },
    session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
    rateLimit: { enabled: true, storage: "database", window: 60, max: 120, customRules: { "/sign-in/email": { window: 60, max: 10 } } },
    advanced: { ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] } },
    telemetry: { enabled: false },
    plugins: [nextCookies()],
  });
