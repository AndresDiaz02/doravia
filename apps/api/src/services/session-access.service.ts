import { db, users, tenants, user_accesos, USER_ROLES } from "@workspace/db";
import type { User, UserAcceso, Tenant } from "@workspace/db";
import { and, eq } from "drizzle-orm";

export interface AuthorizationStamp {
  userVersion: number;
  membershipId: string | null;
  membershipVersion: number;
}
type Reader = Pick<typeof db, "select">;
type AuthUser = Pick<User, "id" | "tenant_id" | "activo" | "role" | "auth_version" | "permisos_contables" | "permisos_dian">;
type AuthTenant = Pick<Tenant, "id" | "activo">;
type AuthMember = Pick<UserAcceso, "id" | "user_id" | "tenant_id" | "activo" | "role" | "auth_version" | "permisos_contables" | "permisos_dian">;

function resolve<U extends AuthUser, T extends AuthTenant>(user: U | undefined, tenant: T | undefined, member: AuthMember | null | undefined) {
  if (!user?.activo || !tenant?.activo) throw new Error("Acceso revocado o empresa inactiva.");
  const home = user.tenant_id === tenant.id;
  if (!home && (!member?.activo || member.user_id !== user.id || member.tenant_id !== tenant.id)) {
    throw new Error("No tienes acceso vigente a esa empresa.");
  }
  const permissions = home ? user : member!;
  if (!USER_ROLES.includes(permissions.role)) throw new Error("Rol inválido.");
  const stamp: AuthorizationStamp = {
    userVersion: user.auth_version,
    membershipId: home ? null : member!.id,
    membershipVersion: home ? 0 : member!.auth_version,
  };
  return { user, tenant, role: permissions.role, contable: permissions.permisos_contables, dian: permissions.permisos_dian, stamp };
}

/** One indexed SQL statement per protected request; no authorization cache. */
export async function currentAccess(userId: string, tenantId: string, reader: Reader = db) {
  const [row] = await reader.select({
    user: { id: users.id, tenant_id: users.tenant_id, activo: users.activo, role: users.role, auth_version: users.auth_version, permisos_contables: users.permisos_contables, permisos_dian: users.permisos_dian },
    tenant: { id: tenants.id, activo: tenants.activo },
    member: { id: user_accesos.id, user_id: user_accesos.user_id, tenant_id: user_accesos.tenant_id, activo: user_accesos.activo, role: user_accesos.role, auth_version: user_accesos.auth_version, permisos_contables: user_accesos.permisos_contables, permisos_dian: user_accesos.permisos_dian },
  })
    .from(users)
    .innerJoin(tenants, eq(tenants.id, tenantId))
    .leftJoin(user_accesos, and(eq(user_accesos.user_id, users.id), eq(user_accesos.tenant_id, tenantId)))
    .where(eq(users.id, userId)).limit(1);
  return resolve(row?.user, row?.tenant, row?.member);
}

/** Lock in user -> tenant -> membership order while minting/rotating credentials.
 * UPDATE/DELETE revocations serialize with issuance; every subsequent request
 * still revalidates its version. No network I/O is performed inside this lock.
 */
export async function lockedAccess(userId: string, tenantId: string, reader: Reader) {
  const [user] = await reader.select().from(users).where(eq(users.id, userId)).limit(1).for("share");
  const [tenant] = await reader.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1).for("share");
  const [member] = user?.tenant_id !== tenantId
    ? await reader.select().from(user_accesos).where(and(eq(user_accesos.user_id, userId), eq(user_accesos.tenant_id, tenantId))).limit(1).for("share")
    : [];
  return resolve(user, tenant, member);
}

export function assertStamp(expected: AuthorizationStamp | undefined, actual: AuthorizationStamp) {
  if (!expected || expected.userVersion !== actual.userVersion || expected.membershipId !== actual.membershipId || expected.membershipVersion !== actual.membershipVersion) {
    throw new Error("La autorización de la sesión cambió. Inicia sesión de nuevo.");
  }
}
