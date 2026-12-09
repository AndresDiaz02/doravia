import{executionEnvironment,requireVerifiedStaging}from'../runtime/config.js';
import {subscriptionPolicy} from "../lib/subscription-policy.js";
import { Resend } from "resend";
import type { Factura, Cliente, Tenant } from "@workspace/db";
import { db, tenants, users, cotizaciones } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const FROM = process.env.RESEND_FROM ?? "Doravia <notificaciones@doraviasoft.com>";
const APP_URL = process.env.APP_URL ?? "https://app.doraviasoft.com";

const COP = new Intl.NumberFormat("es-CO", {
  style: "currency", currency: "COP", minimumFractionDigits: 0,
});

let _resend: Resend | null = null;
function escaparHtml(valor: string): string {
  return valor.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function getResend(): Resend | null {
  if (!process.env.RESEND_API_KEY) return null;
  if (!_resend) _resend = new Resend(process.env.RESEND_API_KEY);
  return _resend;
}

async function send(opts: {
  to: string;
  subject: string;
  html: string;
  attachments?: { filename: string; content: Buffer; contentType: string }[];
  idempotencyKey?: string;
}): Promise<{delivered:boolean;providerId?:string}> {
  if(executionEnvironment()==='staging'){requireVerifiedStaging();return{delivered:false};}
  const client = getResend();
  if (!client) {
    console.warn(`[EMAIL] Resend no configurado — no se envió a ${opts.to}: ${opts.subject}`);
    return {delivered:false};
  }
  const { error, data } = await client.emails.send({
    from: FROM,
    to: opts.to,
    subject: opts.subject,
    html: opts.html,
    attachments: opts.attachments,
  }, opts.idempotencyKey?{idempotencyKey:opts.idempotencyKey}:undefined);
  if (error) throw new Error(`Resend error: ${error.message}`);
  return {delivered:Boolean(data?.id),...(data?.id?{providerId:data.id}:{})};
}

/** Correo genérico para avisos operativos que salen desde la cola. */
export async function enviarNotificacionSistema(params: {
  destinatario: string;
  titulo: string;
  mensaje: string;
  enlace?: string;
  idempotencyKey?:string;
}): Promise<{delivered:boolean;providerId?:string}> {
  const link = params.enlace ? `${APP_URL}${params.enlace}` : APP_URL;
  const titulo = escaparHtml(params.titulo);
  const mensaje = escaparHtml(params.mensaje);
  const cuerpo = `
    <h2 style="color:#111827;font-size:18px;margin:0 0 12px;">${titulo}</h2>
    <p style="color:#4b5563;margin:0 0 24px;font-size:14px;line-height:1.6;">${mensaje}</p>
    <p style="margin:0;">
      <a href="${link}" style="display:inline-block;background:#4F46E5;color:#fff;font-weight:600;font-size:14px;padding:12px 24px;border-radius:8px;text-decoration:none;">Ver en Doravia</a>
    </p>
  `;
  return send({ to: params.destinatario, subject: params.titulo, html: baseLayout(titulo, cuerpo), idempotencyKey:params.idempotencyKey });
}

function baseLayout(titulo: string, cuerpo: string): string {
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${titulo}</title>
</head>
<body style="margin:0;padding:0;background:#f9fafb;font-family:system-ui,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr><td align="center" style="padding:32px 16px;">
      <table width="100%" style="max-width:560px;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;">
        <tr>
          <td style="background:#16a34a;padding:20px 32px;">
            <span style="color:#fff;font-size:22px;font-weight:700;letter-spacing:-0.5px;">Doravia</span>
            <span style="color:#bbf7d0;font-size:12px;margin-left:8px;">Facturación electrónica</span>
          </td>
        </tr>
        <tr><td style="padding:32px;">${cuerpo}</td></tr>
        <tr>
          <td style="background:#f3f4f6;padding:16px 32px;text-align:center;color:#9ca3af;font-size:11px;">
            Este correo fue generado automáticamente por Doravia. Por favor no respondas a este mensaje.
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

export async function enviarFacturaAceptada(
  factura: Factura,
  cliente: Cliente,
  tenant: Tenant,
  pdfBuffer: Buffer,
): Promise<void> {
  if (!cliente.correo) return;

  const fecha = new Date(factura.fecha_emision).toLocaleDateString("es-CO", {
    day: "2-digit", month: "long", year: "numeric",
  });

  const cuerpo = `
    <h2 style="color:#111827;font-size:18px;margin:0 0 8px;">Factura electrónica recibida</h2>
    <p style="color:#6b7280;margin:0 0 24px;font-size:14px;">
      ${tenant.nombre} te ha enviado la siguiente factura electrónica.
    </p>
    <table style="width:100%;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;margin-bottom:24px;">
      <tr style="background:#f9fafb;">
        <td style="padding:12px 16px;font-size:13px;color:#374151;font-weight:600;">N° Factura</td>
        <td style="padding:12px 16px;font-size:13px;color:#111827;">${factura.numero}</td>
      </tr>
      <tr>
        <td style="padding:12px 16px;font-size:13px;color:#374151;font-weight:600;border-top:1px solid #f3f4f6;">Fecha</td>
        <td style="padding:12px 16px;font-size:13px;color:#111827;border-top:1px solid #f3f4f6;">${fecha}</td>
      </tr>
      <tr style="background:#f9fafb;">
        <td style="padding:12px 16px;font-size:13px;color:#374151;font-weight:600;border-top:1px solid #f3f4f6;">Total</td>
        <td style="padding:12px 16px;font-size:16px;color:#16a34a;font-weight:700;border-top:1px solid #f3f4f6;">
          ${COP.format(Number(factura.total))}
        </td>
      </tr>
    </table>
    <p style="color:#6b7280;font-size:13px;margin:0;">
      La factura en formato PDF se adjunta a este correo.
    </p>
    ${factura.cufe ? `<p style="color:#9ca3af;font-size:11px;margin-top:12px;word-break:break-all;">CUFE: ${factura.cufe}</p>` : ""}
  `;

  await send({
    to: cliente.correo,
    subject: `Factura electrónica ${factura.numero} de ${tenant.nombre}`,
    html: baseLayout(`Factura ${factura.numero}`, cuerpo),
    attachments: [{ filename: `${factura.numero}.pdf`, content: pdfBuffer, contentType: "application/pdf" }],
  });
}

export async function enviarAlertaCobro(
  facturas: { numero: string; total: string; dias_vencida: number; fecha_vencimiento: string }[],
  cliente: Cliente,
  tenant: Tenant,
): Promise<void> {
  if (!cliente.correo || facturas.length === 0) return;

  const totalPendiente = facturas.reduce((s, f) => s + Number(f.total), 0);
  const filas = facturas.map((f) => `
    <tr>
      <td style="padding:10px 14px;font-size:13px;color:#111827;border-top:1px solid #f3f4f6;">${f.numero}</td>
      <td style="padding:10px 14px;font-size:13px;color:#111827;border-top:1px solid #f3f4f6;">${COP.format(Number(f.total))}</td>
      <td style="padding:10px 14px;font-size:13px;border-top:1px solid #f3f4f6;color:${f.dias_vencida > 30 ? "#dc2626" : "#d97706"};">
        ${f.dias_vencida} día(s)
      </td>
    </tr>
  `).join("");

  const cuerpo = `
    <h2 style="color:#111827;font-size:18px;margin:0 0 8px;">Recordatorio de pago</h2>
    <p style="color:#6b7280;margin:0 0 24px;font-size:14px;">
      Tienes ${facturas.length} factura(s) pendiente(s) de pago con <strong>${tenant.nombre}</strong>.
    </p>
    <table style="width:100%;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;margin-bottom:20px;">
      <thead>
        <tr style="background:#f9fafb;">
          <th style="padding:10px 14px;font-size:12px;color:#6b7280;text-align:left;font-weight:600;">Factura</th>
          <th style="padding:10px 14px;font-size:12px;color:#6b7280;text-align:left;font-weight:600;">Valor</th>
          <th style="padding:10px 14px;font-size:12px;color:#6b7280;text-align:left;font-weight:600;">Días vencida</th>
        </tr>
      </thead>
      <tbody>${filas}</tbody>
      <tfoot>
        <tr style="background:#fef2f2;">
          <td colspan="2" style="padding:12px 14px;font-size:13px;color:#374151;font-weight:700;border-top:2px solid #fecaca;">Total pendiente</td>
          <td style="padding:12px 14px;font-size:15px;color:#dc2626;font-weight:700;border-top:2px solid #fecaca;">${COP.format(totalPendiente)}</td>
        </tr>
      </tfoot>
    </table>
    <p style="color:#6b7280;font-size:13px;">Por favor comunícate con nosotros para coordinar el pago.</p>
  `;

  await send({
    to: cliente.correo,
    subject: `Recordatorio de pago — ${facturas.length} factura(s) pendiente(s)`,
    html: baseLayout("Recordatorio de pago", cuerpo),
  });
}

export async function enviarConfirmacionContador(
  email: string,
  nombre: string,
  token: string,
): Promise<void> {
  const link = `${APP_URL}/registro-contador/confirmar?token=${encodeURIComponent(token)}`;
  if (!getResend()) {
    console.warn(`[EMAIL] Resend no configurado — link confirmación contador: ${link}`);
    return;
  }

  const cuerpo = `
    <h2 style="color:#111827;font-size:18px;margin:0 0 8px;">Confirma tu registro como contador</h2>
    <p style="color:#6b7280;margin:0 0 24px;font-size:14px;">
      Hola <strong>${nombre}</strong>, gracias por registrarte como contador en Doravia.
      Confirma tu correo para activar tu cuenta y comenzar a gestionar empresas.
    </p>
    <p style="margin:0 0 24px;">
      <a href="${link}" style="display:inline-block;background:#16a34a;color:#fff;font-weight:600;font-size:14px;padding:12px 28px;border-radius:8px;text-decoration:none;">
        Confirmar mi cuenta
      </a>
    </p>
    <p style="color:#9ca3af;font-size:12px;margin:0 0 8px;">Este enlace es válido por 48 horas.</p>
    <p style="color:#9ca3af;font-size:11px;margin:0;word-break:break-all;">O copia en tu navegador: ${link}</p>
  `;

  await send({ to: email, subject: "Confirma tu cuenta de contador en Doravia", html: baseLayout("Confirmar cuenta contador", cuerpo) });
}

export async function enviarEmailBienvenida(params: {
  destinatario: string;
  nombre: string;
  empresa: string;
}): Promise<void> {
  if (!getResend()) {
    console.warn(`[EMAIL] Resend no configurado — bienvenida no enviada a ${params.destinatario}`);
    return;
  }

  const cuerpo = `
    <h2 style="color:#111827;font-size:18px;margin:0 0 8px;">¡Bienvenido a Doravia, ${params.nombre}!</h2>
    <p style="color:#6b7280;margin:0 0 16px;font-size:14px;">
      Tu empresa <strong>${params.empresa}</strong> ya está activa en Doravia.
      Ahora puedes facturar electrónicamente, gestionar tu inventario y controlar tu punto de venta
      desde un solo lugar.
    </p>
    <p style="margin:0 0 24px;">
      <a href="${APP_URL}"
         style="display:inline-block;background:#16a34a;color:#fff;font-weight:600;font-size:14px;padding:12px 28px;border-radius:8px;text-decoration:none;">
        Entrar a mi cuenta →
      </a>
    </p>
    <p style="color:#9ca3af;font-size:12px;margin:0;">
      ¿Tienes preguntas? Escríbenos a <a href="mailto:epsa2211@gmail.com" style="color:#16a34a;">epsa2211@gmail.com</a>
    </p>
  `;

  await send({
    to: params.destinatario,
    subject: `Bienvenido a Doravia, ${params.nombre}`,
    html: baseLayout("Bienvenido a Doravia", cuerpo),
  });
}

export async function enviarResetPassword(
  email: string,
  nombre: string,
  token: string,
): Promise<void> {
  const link = `${APP_URL}/recuperar-password?token=${encodeURIComponent(token)}`;
  if (!getResend()) {
    console.warn(`[EMAIL] Resend no configurado — link reset password: ${link}`);
    return;
  }

  const cuerpo = `
    <h2 style="color:#111827;font-size:18px;margin:0 0 8px;">Recupera tu contraseña</h2>
    <p style="color:#6b7280;margin:0 0 24px;font-size:14px;">
      Hola <strong>${nombre}</strong>, recibimos una solicitud para restablecer la contraseña de tu cuenta en Doravia.
    </p>
    <p style="margin:0 0 24px;">
      <a href="${link}" style="display:inline-block;background:#16a34a;color:#fff;font-weight:600;font-size:14px;padding:12px 28px;border-radius:8px;text-decoration:none;">
        Restablecer contraseña
      </a>
    </p>
    <p style="color:#9ca3af;font-size:12px;margin:0 0 8px;">Este enlace es válido por <strong>1 hora</strong>. Si no solicitaste este cambio, ignora este correo.</p>
    <p style="color:#9ca3af;font-size:11px;margin:0;word-break:break-all;">O copia en tu navegador: ${link}</p>
  `;

  await send({ to: email, subject: "Restablece tu contraseña de Doravia", html: baseLayout("Recuperar contraseña", cuerpo) });
}

export async function enviarBienvenidaTrial(params: {
  destinatario: string;
  nombre: string;
  empresa: string;
  plan: string;
}): Promise<void> {
  const cuerpo = `
    <h2 style="color:#111827;font-size:18px;margin:0 0 8px;">¡Tu prueba gratuita está activa!</h2>
    <p style="color:#6b7280;margin:0 0 16px;font-size:14px;">
      Hola <strong>${params.nombre}</strong>, tu empresa <strong>${params.empresa}</strong> tiene acceso completo al plan
      <strong>${params.plan}</strong> durante <strong>${subscriptionPolicy().trialDays} días</strong>.
    </p>
    <p style="color:#6b7280;margin:0 0 24px;font-size:14px;">
      Explora las funcionalidades y límites de tu plan. Consulta Mi plan para solicitar la activación mediante un canal de pago validado.
    </p>
    <p style="margin:0 0 24px;">
      <a href="${APP_URL}" style="display:inline-block;background:#4F46E5;color:#fff;font-weight:600;font-size:14px;padding:12px 28px;border-radius:8px;text-decoration:none;">
        Entrar a Doravia →
      </a>
    </p>
    <p style="color:#9ca3af;font-size:12px;margin:0;">
      ¿Tienes preguntas? Escríbenos a <a href="mailto:epsa2211@gmail.com" style="color:#4F46E5;">epsa2211@gmail.com</a>
    </p>
  `;
  await send({ to: params.destinatario, subject: `Tu prueba gratuita de Doravia está lista, ${params.nombre}`, html: baseLayout("Prueba gratuita activa", cuerpo) });
}

export async function enviarAvisoTrialPorVencer(params: {
  destinatario: string;
  nombre: string;
  empresa: string;
  diasRestantes: number;
}): Promise<void> {
  const urgencia = params.diasRestantes === 1 ? "¡Solo queda 1 día!" : `Quedan ${params.diasRestantes} días`;
  const cuerpo = `
    <h2 style="color:#b45309;font-size:18px;margin:0 0 8px;">${urgencia} de prueba gratuita</h2>
    <p style="color:#6b7280;margin:0 0 16px;font-size:14px;">
      Hola <strong>${params.nombre}</strong>, tu período de prueba para <strong>${params.empresa}</strong> vence en
      <strong>${params.diasRestantes} ${params.diasRestantes === 1 ? "día" : "días"}</strong>.
    </p>
    <p style="color:#6b7280;margin:0 0 24px;font-size:14px;">
      Activa tu plan para no perder el acceso a tus facturas, clientes y datos.
    </p>
    <p style="margin:0 0 24px;">
      <a href="${APP_URL}/mi-plan" style="display:inline-block;background:#4F46E5;color:#fff;font-weight:600;font-size:14px;padding:12px 28px;border-radius:8px;text-decoration:none;">
        Activar mi plan →
      </a>
    </p>
    <p style="color:#9ca3af;font-size:12px;margin:0;">
      ¿Necesitas ayuda? Escríbenos a <a href="mailto:epsa2211@gmail.com" style="color:#4F46E5;">epsa2211@gmail.com</a>
    </p>
  `;
  await send({ to: params.destinatario, subject: `${urgencia} de tu prueba gratuita en Doravia`, html: baseLayout("Prueba por vencer", cuerpo) });
}

export async function enviarTrialSuspendido(params: {
  destinatario: string;
  nombre: string;
  empresa: string;
}): Promise<void> {
  const cuerpo = `
    <h2 style="color:#dc2626;font-size:18px;margin:0 0 8px;">Tu prueba gratuita ha terminado</h2>
    <p style="color:#6b7280;margin:0 0 16px;font-size:14px;">
      Hola <strong>${params.nombre}</strong>, el período de prueba de <strong>${params.empresa}</strong> ha vencido y
      el acceso ha sido suspendido temporalmente.
    </p>
    <p style="color:#6b7280;margin:0 0 24px;font-size:14px;">
      Tus datos están seguros. Activa tu plan para recuperar el acceso de inmediato.
    </p>
    <p style="margin:0 0 24px;">
      <a href="${APP_URL}/mi-plan" style="display:inline-block;background:#4F46E5;color:#fff;font-weight:600;font-size:14px;padding:12px 28px;border-radius:8px;text-decoration:none;">
        Activar mi plan →
      </a>
    </p>
    <p style="color:#9ca3af;font-size:12px;margin:0;">
      ¿Tienes preguntas? Escríbenos a <a href="mailto:epsa2211@gmail.com" style="color:#4F46E5;">epsa2211@gmail.com</a>
    </p>
  `;
  await send({ to: params.destinatario, subject: "Tu prueba de Doravia ha terminado — activa tu plan", html: baseLayout("Prueba terminada", cuerpo) });
}

// Notifica al admin del tenant cuando una cotización es pagada en línea.
// Lanzado de forma asíncrona (fire-and-forget) desde el webhook handler.
export async function notificarAdminPago(tenantId: string, cotizacionId: string, monto: number): Promise<void> {
  const [tenant] = await db.select({ nombre: tenants.nombre }).from(tenants).where(eq(tenants.id, tenantId)).limit(1);
  const [cot] = await db.select({ numero: cotizaciones.numero }).from(cotizaciones).where(eq(cotizaciones.id, cotizacionId)).limit(1);
  const [admin] = await db
    .select({ correo: users.email })
    .from(users)
    .where(and(eq(users.tenant_id, tenantId), eq(users.role, "admin")))
    .limit(1);

  if (!admin?.correo) return;

  const cuerpo = `
    <h2 style="color:#16a34a;font-size:18px;margin:0 0 8px;">¡Cotización pagada!</h2>
    <p style="color:#6b7280;margin:0 0 16px;font-size:14px;">
      La cotización <strong>${cot?.numero ?? cotizacionId}</strong> de <strong>${tenant?.nombre ?? tenantId}</strong>
      ha sido pagada en línea por <strong>${COP.format(monto)}</strong>.
    </p>
    <p style="color:#6b7280;font-size:13px;margin:0;">
      Puedes verla en el módulo de Cotizaciones de tu cuenta Doravia.
    </p>
  `;
  await send({
    to: admin.correo,
    subject: `Cotización ${cot?.numero ?? ""} pagada — ${COP.format(monto)}`,
    html: baseLayout("Cotización pagada", cuerpo),
  });
}
