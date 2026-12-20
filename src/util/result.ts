import type { ErrorResult, Result, SuccessResult } from "../types/result";

export type { ErrorResult, Result, SuccessResult };

export function success<T>(data: T): SuccessResult<T> {
  return { success: true, data };
}

export function failure(error: string | Error, statusCode?: number): ErrorResult {
  const message = error instanceof Error ? error.message : error;
  return { success: false, error: message, statusCode };
}
