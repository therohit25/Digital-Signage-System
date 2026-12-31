export type Failure = { ok: false; message: string; details?: string[] };

export type ActionResult = { ok: true } | Failure;

export type DataResult<T> = { ok: true; data: T } | Failure;

export type FormAction = (form: FormData) => Promise<ActionResult>;
