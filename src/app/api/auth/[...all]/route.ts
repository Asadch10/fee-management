import { getAuth } from "@/server/request";
const handler = async (r: Request) => (await getAuth()).handler(r);
export { handler as GET, handler as POST };
