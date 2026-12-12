import type { RequestHandler } from "express";
import { z } from "zod";

type RequestSchemas = {
  body?: z.ZodType;
  params?: z.ZodType;
  query?: z.ZodType;
};

export type ValidatedRequest<S extends RequestSchemas> = {
  [K in keyof S]: S[K] extends z.ZodType ? z.infer<S[K]> : never;
};

export const validateRequest = <const S extends RequestSchemas>(
  schemas: S,
): RequestHandler => {
  return (req, res, next) => {
    const validated: Partial<Record<keyof RequestSchemas, unknown>> = {};

    try {
      if (schemas.body) {
        validated.body = schemas.body.parse(req.body);
      }
      if (schemas.params) {
        validated.params = schemas.params.parse(req.params);
      }
      if (schemas.query) {
        validated.query = schemas.query.parse(req.query);
      }

      res.locals.validated = validated;
      next();
    } catch (error) {
      next(error);
    }
  };
};
