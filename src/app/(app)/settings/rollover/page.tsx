import type { Metadata } from "next";
import { Page } from "@/components/page";
import { RolloverForm } from "@/components/settings-forms";
import { addDays } from "@/lib/dates";
import { settingsLists } from "@/server/queries";
import { pageCtx } from "@/server/request";
export const metadata: Metadata = { title: "Start the next session" };
export default async function Rollover() {
  const c = await pageCtx("settings.manage"), l = await settingsLists(c), cur = l.sessions.find((x) => x.status === "active")!, up = (d: string) => `${Number(d.slice(0, 4)) + 1}${d.slice(4)}`, startsOn = addDays(cur.endsOn, 1);
  return <Page title="Start the next session" back={{ href: "/settings?tab=sessions", label: "Sessions" }}><p className="-mt-3 mb-8 max-w-[64ch] text-ink-2">Closes {cur.name}, copies its classes and sections into the new session, moves the students, and carries every unpaid balance forward. It happens in one step or not at all.</p><RolloverForm classes={l.classes.filter((x) => x.sessionId === cur.id && x.active).map(({ id, name, students }) => ({ id, name, students }))} next={{ name: cur.name.replace(/\d{4}/g, (y) => String(Number(y) + 1)), startsOn, endsOn: up(cur.endsOn) }} /></Page>;
}
