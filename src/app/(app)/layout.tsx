import { Shell } from "@/components/shell";
import { pageCtx } from "@/server/request";
export const dynamic = "force-dynamic";
export default async function Layout({ children }: { children: React.ReactNode }) {
  const c = await pageCtx();
  if (c.school.status !== "active") return <main className="mx-auto max-w-lg px-6 py-32"><h1 className="text-2xl">This school is suspended</h1><p className="mt-2 text-ink-2">Its records are safe. Contact Maktab support to restore access.</p></main>;
  return <Shell permissions={[...c.permissions]} school={{ name: c.school.name, code: c.school.code }} user={{ name: c.user.name, role: c.role.name }}>{children}</Shell>;
}
