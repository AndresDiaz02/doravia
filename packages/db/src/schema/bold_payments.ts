import { pgTable, uuid, varchar, numeric, timestamp, jsonb, integer, index, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { tenants } from "./tenants.ts";

export const bold_payments = pgTable("bold_payments", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenant_id: uuid("tenant_id").references(() => tenants.id),
  reference_id: varchar("reference_id", { length: 100 }).notNull().unique(),
  transaction_id: varchar("transaction_id", { length: 100 }),
  plan_id: varchar("plan_id", { length: 50 }),
  ciclo_pago: varchar("ciclo_pago", { length: 20 }).notNull().default("anual"),
  monto: numeric("monto", { precision: 14, scale: 2 }).notNull(),
  moneda: varchar("moneda", { length: 10 }).notNull().default("COP"),
  metodo_pago: varchar("metodo_pago", { length: 30 }),
  estado: varchar("estado", { length: 30 }).notNull().default("PENDING"),
  descripcion: varchar("descripcion", { length: 200 }),
  callback_url: varchar("callback_url", { length: 500 }),
  bold_response: jsonb("bold_response").$type<Record<string, unknown>>(),
  registro_email: varchar("registro_email", { length: 200 }),
  registro_secret_hash: varchar("registro_secret_hash", { length: 64 }),
  registro_secret_expires_at: timestamp("registro_secret_expires_at", { withTimezone: true }),
  registro_secret_used_at: timestamp("registro_secret_used_at", { withTimezone: true }),
  // estado is the provider state; application_state tracks local effects independently.
  application_state: varchar("application_state", { length: 30 }).notNull().default("PENDING"),
  purchase_snapshot: jsonb("purchase_snapshot").$type<Record<string, unknown>>(),
  provider_confirmation: jsonb("provider_confirmation").$type<Record<string, unknown>>(),
  confirmed_at: timestamp("confirmed_at", { withTimezone: true }),
  applied_at: timestamp("applied_at", { withTimezone: true }),
  applied_result: jsonb("applied_result").$type<Record<string, unknown>>(),
  attempt_count: integer("attempt_count").notNull().default(0),
  check_attempts: integer("check_attempts").notNull().default(0),
  last_error_code: varchar("last_error_code", { length: 120 }),
  next_attempt_at: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
  last_checked_at: timestamp("last_checked_at", { withTimezone: true }),
  lease_token: uuid("lease_token"),
  lease_until: timestamp("lease_until", { withTimezone: true }),
  created_at: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("bold_payments_application_queue_idx").on(t.application_state, t.next_attempt_at, t.lease_until),
  index("bold_payments_poll_queue_idx").on(t.estado, t.next_attempt_at),
  uniqueIndex("bold_payments_tenant_id_unique").on(t.tenant_id, t.id),
  uniqueIndex("bold_payments_transaction_unique").on(t.transaction_id).where(sql`${t.transaction_id} IS NOT NULL`),
]);

export const bold_payment_events = pgTable("bold_payment_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  payment_id: uuid("payment_id").notNull().references(() => bold_payments.id),
  kind: varchar("kind", { length: 50 }).notNull(),
  provider_state: varchar("provider_state", { length: 30 }).notNull(),
  application_state: varchar("application_state", { length: 30 }).notNull(),
  attempt: integer("attempt").notNull().default(0),
  code: varchar("code", { length: 120 }),
  details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
  created_at: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [index("bold_payment_events_payment_created_idx").on(t.payment_id, t.created_at)]);

export type BoldPayment = typeof bold_payments.$inferSelect;
export type NewBoldPayment = typeof bold_payments.$inferInsert;
