import type { Page } from '@signage/shared-types';
import type { HydratedDocument, Model, QueryFilter } from 'mongoose';
import type { PageQueryDto } from '../dto/page-query.dto.js';

export async function paginate<T, R>(
  model: Model<T>,
  filter: QueryFilter<T>,
  { page, limit }: PageQueryDto,
  sort: Record<string, 1 | -1>,
  toResponse: (document: HydratedDocument<T>) => R,
): Promise<Page<R>> {
  const [documents, total] = await Promise.all([
    model
      .find(filter)
      // _id breaks ties, so that items never repeat or go missing between pages.
      .sort({ ...sort, _id: 1 })
      .collation({ locale: 'en', strength: 2 })
      .skip((page - 1) * limit)
      .limit(limit),
    model.countDocuments(filter),
  ]);
  return { items: documents.map((document) => toResponse(document as HydratedDocument<T>)), total, page, limit };
}
