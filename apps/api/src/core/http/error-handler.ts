import { type ErrorRequestHandler, type RequestHandler } from "express";
import { ZodError } from "zod";

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new HttpError(404, `Route ${req.method} ${req.originalUrl} not found`));
};

export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  _req,
  res,
  next,
) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof ZodError) {
    res.status(400).json({
      error: {
        message: "Request validation failed",
        issues: error.issues.map(({ code, path, message }) => ({
          code,
          path,
          message,
        })),
      },
    });
    return;
  }

  const status =
    error instanceof HttpError
      ? error.status
      : (getClientErrorStatus(error) ?? 500);
  const message =
    status < 500 && error instanceof Error
      ? error.message
      : "Internal Server Error";

  if (status >= 500) {
    console.error(error);
  }

  res.status(status).json({ error: { message } });
};

const getClientErrorStatus = (error: unknown): number | undefined => {
  if (typeof error !== "object" || error === null) {
    return undefined;
  }

  const { status, statusCode } = error as {
    status?: unknown;
    statusCode?: unknown;
  };
  const candidate = typeof status === "number" ? status : statusCode;

  return typeof candidate === "number" &&
    Number.isInteger(candidate) &&
    candidate >= 400 &&
    candidate < 500
    ? candidate
    : undefined;
};
