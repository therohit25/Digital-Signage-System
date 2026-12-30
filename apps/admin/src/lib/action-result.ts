export type ActionResult = { ok: true } | { ok: false; message: string; details?: string[] };

export type FormAction = (form: FormData) => Promise<ActionResult>;
