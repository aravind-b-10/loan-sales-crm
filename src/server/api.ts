import "server-only";
import { unstable_rethrow } from "next/navigation";
import { AppError } from "./errors";

const STATUS: Record<AppError["code"], number> = { BAD_REQUEST: 400, UNAUTHORIZED: 401, FORBIDDEN: 403, NOT_FOUND: 404, CONFLICT: 409 };

/** Wraps a route handler so domain errors become proper HTTP responses. */
export function apiHandler<Args extends unknown[]>(fn: (...args: Args) => Promise<Response>) {
  return async (...args: Args): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (err) {
      unstable_rethrow(err);
      if (err instanceof AppError) return Response.json({ error: err.message }, { status: STATUS[err.code] });
      console.error("[api]", err);
      return Response.json({ error: "Internal error" }, { status: 500 });
    }
  };
}
