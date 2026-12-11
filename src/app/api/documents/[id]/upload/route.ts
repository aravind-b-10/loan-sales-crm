import { apiHandler } from "@/server/api";
import { requireUser } from "@/server/auth/session";
import { AppError } from "@/server/errors";
import { uploadDocument } from "@/server/services/documents";
import { MAX_UPLOAD_BYTES } from "@/server/workflow/document";

/** Multipart upload of a single document file (field name "file"). */
export const POST = apiHandler(async (req: Request, ctx: RouteContext<"/api/documents/[id]/upload">) => {
  const actor = await requireUser();
  const { id } = await ctx.params;
  const declared = Number(req.headers.get("content-length") ?? 0);
  // Multipart overhead is small; anything far above the file limit is rejected before parsing.
  if (declared > MAX_UPLOAD_BYTES + 64 * 1024) throw new AppError("File is larger than 4 MB.");
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new AppError("Send the file as multipart/form-data in a field named \"file\".");
  }
  const file = form.get("file");
  if (!(file instanceof File)) throw new AppError("Choose a file to upload.");
  if (file.size > MAX_UPLOAD_BYTES) throw new AppError("File is larger than 4 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const result = await uploadDocument(actor, id, { name: file.name, type: file.type, bytes });
  return Response.json({ ok: true, document: result });
});
