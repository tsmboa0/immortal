/** POST creator session cookie from connected wallet — no navigation. */
export async function syncCreatorSession(publicKey: string): Promise<boolean> {
  const res = await fetch("/api/auth/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ publicKey }),
  });
  return res.ok;
}
