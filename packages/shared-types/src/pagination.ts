export interface PageQuery {
  /** Starts at 1. */
  page?: number;
  /** 1 to 100, default 20. */
  limit?: number;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}
