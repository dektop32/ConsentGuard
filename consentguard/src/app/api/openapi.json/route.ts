import { buildOpenApi } from '@/lib/openapi';

export const dynamic = 'force-static';

/** OpenAPI document for the REST API. */
export function GET(req: Request) {
  return Response.json(buildOpenApi(new URL(req.url).origin));
}
