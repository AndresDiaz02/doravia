import cron from "node-cron";
import { randomUUID } from "node:crypto";
import { and, eq, lte, or, isNull, sql } from "drizzle-orm";
import { db, notification_queue, users } from "@workspace/db";
import { enviarNotificacionSistema } from "../services/email.service.js";
import { NOTIFICATION_TEMPLATES } from "../services/notification-templates.js";
export type NotificationAck = {
    delivered: boolean;
    providerId?: string;
    simulated?: boolean;
};
export async function procesarNotificacionesEmail(now = new Date(), sender: (p: Parameters<typeof enviarNotificacionSistema>[0]) => Promise<NotificationAck> = enviarNotificacionSistema) {
    if (process.env.NOTIFICATION_EMAIL_DISPATCH_ENABLED !== "true" || !process.env.RESEND_API_KEY)
        return;
    const wallStart = Date.now();
    for (let i = 0; i < 25; i++) {
        const claimNow = new Date(now.getTime() + Date.now() - wallStart);
        const claim = await db.transaction(async (tx) => {
            const [row] = await tx.select().from(notification_queue).where(and(eq(notification_queue.channel, "email"), lte(notification_queue.scheduled_at, claimNow), sql `${notification_queue.status} IN ('pending','processing')`, or(isNull(notification_queue.lease_until), lte(notification_queue.lease_until, claimNow)))).limit(1).for("update", { skipLocked: true });
            if (!row)
                return null;
            const token = randomUUID();
            await tx.update(notification_queue).set({ status: "processing", lease_token: token, lease_until: new Date(claimNow.getTime() + 180000) }).where(eq(notification_queue.id, row.id));
            return { ...row, token };
        });
        if (!claim)
            break;
        try {
            const template = NOTIFICATION_TEMPLATES[claim.template];
            if (!template)
                throw Error("UNKNOWN_TEMPLATE");
            const [admin] = await db.select({ email: users.email }).from(users).where(and(eq(users.tenant_id, claim.tenant_id), eq(users.role, "admin"), eq(users.activo, true))).limit(1);
            if (!admin)
                throw Error("NO_ACTIVE_ADMIN");
            const ack = await sender({ destinatario: admin.email, titulo: template.title, mensaje: template.body((claim.payload ?? {}) as Record<string, string>), enlace: template.link, idempotencyKey: `doravia:notification:${claim.id}` });
            if ((!ack.delivered || !ack.providerId) && !ack.simulated)
                throw Error("PROVIDER_ACK_MISSING");
            await db.update(notification_queue).set({ status: ack.simulated ? "sent_stub" : "sent", sent_at: ack.simulated ? null : now, provider_id: ack.simulated ? null : ack.providerId ?? null, error: null, lease_token: null, lease_until: null }).where(and(eq(notification_queue.id, claim.id), eq(notification_queue.lease_token, claim.token)));
        }
        catch {
            const retries = claim.retry_count + 1;
            await db.update(notification_queue).set({ status: "pending", retry_count: retries, error: "DELIVERY_NOT_CONFIRMED", scheduled_at: new Date(now.getTime() + Math.min(86400000, retries * 900000)), lease_token: null, lease_until: null }).where(and(eq(notification_queue.id, claim.id), eq(notification_queue.lease_token, claim.token)));
        }
    }
}
export function iniciarCronNotificaciones() { cron.schedule("*/5 * * * *", () => { void procesarNotificacionesEmail().catch(() => console.error("[SUB001] Notification queue retained for retry.")); }); }
