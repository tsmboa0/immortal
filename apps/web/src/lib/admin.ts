import { getCreatorSession } from "@/lib/session";

export const ADMIN_PUBLIC_KEY =
  "0203f032edb25d64c976b1ca93f38bf29344cb54a82e94cb3da05dd692be9aaf577d";

export function isAdminPublicKey(publicKey: string): boolean {
  return publicKey.trim().toLowerCase() === ADMIN_PUBLIC_KEY.toLowerCase();
}

export async function getAdminSession() {
  const creator = await getCreatorSession();
  if (!creator || !isAdminPublicKey(creator.publicKey)) return null;
  return creator;
}
