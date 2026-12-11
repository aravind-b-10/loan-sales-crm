export class AppError extends Error {
  constructor(message: string, public code: "BAD_REQUEST" | "FORBIDDEN" | "NOT_FOUND" | "UNAUTHORIZED" | "CONFLICT" = "BAD_REQUEST") {
    super(message);
    this.name = "AppError";
  }
}
export class ForbiddenError extends AppError {
  constructor(message = "You do not have permission to do that.") {
    super(message, "FORBIDDEN");
  }
}
export class NotFoundError extends AppError {
  constructor(message = "Not found.") {
    super(message, "NOT_FOUND");
  }
}
export class UnauthorizedError extends AppError {
  constructor(message = "Your session has expired. Please sign in again.") {
    super(message, "UNAUTHORIZED");
  }
}
