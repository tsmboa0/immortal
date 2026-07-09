import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const admin = await getAdminSession();
  if (!admin) redirect("/");

  return (
    <div className="min-h-screen bg-[#0a0a0c] text-zinc-200">{children}</div>
  );
}
