import { apiHandler } from "@/server/api";
import { requireUser } from "@/server/auth/session";
import { documentViewUrl } from "@/server/services/documents";

/** Access-checked redirect to a fresh, short-lived signed URL for the stored file. */
export const GET = apiHandler(async (req: Request, ctx: RouteContext<"/api/documents/[id]/view">) => {
  const actor = await requireUser();
  const { id } = await ctx.params;
  const url = await documentViewUrl(actor, id);
  return new Response(null, {
    status: 302,
    headers: { Location: new URL(url, req.url).toString(), "Cache-Control": "no-store, private" },
  });
});
