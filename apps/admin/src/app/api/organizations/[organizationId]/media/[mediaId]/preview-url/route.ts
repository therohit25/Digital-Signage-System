import { ApiError } from '@signage/api-client';
import { getSessionApi } from '@/lib/session';

/** For thumbnails. Server actions run one after another, so they would hold up the user's own. */
export async function GET(
  _request: Request,
  { params }: RouteContext<'/api/organizations/[organizationId]/media/[mediaId]/preview-url'>,
) {
  const { organizationId, mediaId } = await params;
  const headers = { 'Cache-Control': 'no-store' };
  try {
    const { url } = await (await getSessionApi()).media.previewUrl(organizationId, mediaId);
    return Response.json({ url }, { headers });
  } catch (error) {
    return new Response(null, { status: error instanceof ApiError ? error.status : 502, headers });
  }
}
