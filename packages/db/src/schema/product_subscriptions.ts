import { pgTable, uuid, varchar, timestamp, jsonb, uniqueIndex, integer, numeric, index } from "drizzle-orm/pg-core";
import { tenants } from "./tenants.ts";
import { plans } from "./plans.ts";

/** Suscripción independiente por producto, combinable en una misma empresa. */
export const product_subscriptions = pgTable("product_subscriptions", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenant_id: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  product: varchar("product", { length: 20 }).notNull(),
  plan_id: uuid("plan_id").notNull().references(() => plans.id),
  status: varchar("status", { length: 20 }).notNull().default("active"),
  starts_at: timestamp("starts_at", { withTimezone: true }).notNull().defaultNow(),
  ends_at: timestamp("ends_at", { withTimezone: true }).notNull(),
  billing_cycle: varchar("billing_cycle", { length: 20 }).notNull().default("legacy_unknown"),
  origin: varchar("origin", { length: 20 }).notNull().default("legacy"),
  grace_days: integer("grace_days").notNull().default(0),
  suspension_reason: varchar("suspension_reason", { length: 100 }),
  recurring_amount_cop: numeric("recurring_amount_cop", { precision: 14, scale: 2 }),
  first_paid_at: timestamp("first_paid_at", { withTimezone: true }),
  metadata: jsonb("metadata").notNull().default({}),
  created_at: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("product_subscriptions_expiry_idx").on(table.ends_at, table.status),
  uniqueIndex("product_subscriptions_tenant_product_unique").on(table.tenant_id, table.product),
]);

export type ProductSubscription = typeof product_subscriptions.$inferSelect;

/** Append-only application audit, linked to the product and its company. */
export const subscription_transitions = pgTable("subscription_transitions", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenant_id: uuid("tenant_id").notNull().references(() => tenants.id),
  subscription_id: uuid("subscription_id").notNull().references(() => product_subscriptions.id),
  from_state: varchar("from_state", {length:20}).notNull(),
  to_state: varchar("to_state", {length:20}).notNull(),
  reason: varchar("reason", {length:100}).notNull(),
  payment_id: uuid("payment_id"),
  actor_id: uuid("actor_id"),
  details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
  created_at: timestamp("created_at", {withTimezone:true}).notNull().defaultNow(),
}, t=>[index("subscription_transitions_tenant_created_idx").on(t.tenant_id,t.created_at)]);
