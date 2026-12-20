export type SuccessResult<T> = { success: true; data: T };
export type ErrorResult = { success: false; error: string; statusCode?: number };
export type Result<T> = SuccessResult<T> | ErrorResult;
