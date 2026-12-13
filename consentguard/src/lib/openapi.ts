/**
 * OpenAPI 3.0 description of the public REST API under /api/v1.
 * Served at /api/openapi.json and rendered at /docs.
 */

type Op = { summary: string; tags: string[]; auth: 'none' | 'user' | 'staff' | 'apikey'; body?: string; params?: string[] };

const op = (o: Op) => o;

const OPS: Record<string, Record<string, Op>> = {
  '/auth/login': { post: op({ summary: 'Sign in with email, password and optional role', tags: ['Auth'], auth: 'none', body: 'email, password, role?' }) },
  '/auth/refresh': { post: op({ summary: 'Rotate refresh token and issue a new access token', tags: ['Auth'], auth: 'none' }) },
  '/auth/logout': { post: op({ summary: 'Revoke the refresh token and clear cookies', tags: ['Auth'], auth: 'none' }) },
  '/auth/me': { get: op({ summary: 'Current session, profile and consent health', tags: ['Auth'], auth: 'user' }) },
  '/me': { get: op({ summary: 'My profile', tags: ['Me'], auth: 'user' }), patch: op({ summary: 'Update my profile and preferences', tags: ['Me'], auth: 'user' }) },
  '/me/export': { get: op({ summary: 'Export my data (JSON or CSV)', tags: ['Data rights'], auth: 'user', params: ['format'] }) },
  '/me/erase': { post: op({ summary: 'Erase my account (requires typed confirmation)', tags: ['Data rights'], auth: 'user', body: 'confirm' }) },
  '/me/data-requests': { get: op({ summary: 'List my data-rights requests', tags: ['Data rights'], auth: 'user' }), post: op({ summary: 'Open a data-rights request', tags: ['Data rights'], auth: 'user', body: 'type, note?' }) },
  '/consents': { get: op({ summary: 'Consent centre: purposes merged with my consent state', tags: ['Consents'], auth: 'user', params: ['userId?'] }) },
  '/consents/grant': { post: op({ summary: 'Grant a purpose (idempotent)', tags: ['Consents'], auth: 'user', body: 'purposeId' }) },
  '/consents/withdraw': { post: op({ summary: 'Withdraw a purpose (mandatory purposes are refused)', tags: ['Consents'], auth: 'user', body: 'purposeId' }) },
  '/consents/bulk': { post: op({ summary: 'Apply several grant/withdraw actions in one call', tags: ['Consents'], auth: 'user', body: 'items[], userId?' }) },
  '/consents/reconsent': { post: op({ summary: 'Re-confirm all purposes pending after a policy change', tags: ['Consents'], auth: 'user' }) },
  '/consents/check': { get: op({ summary: 'Consent check for other services', tags: ['Consent check'], auth: 'apikey', params: ['subject', 'purpose'] }), post: op({ summary: 'Consent check (JSON body)', tags: ['Consent check'], auth: 'apikey', body: 'subject, purpose' }) },
  '/receipts': { get: op({ summary: 'Consent receipts (paged)', tags: ['Receipts'], auth: 'user', params: ['page', 'pageSize', 'userId?', 'action?'] }) },
  '/receipts/{id}': { get: op({ summary: 'One receipt with integrity check', tags: ['Receipts'], auth: 'user' }) },
  '/receipts/{id}/pdf': { get: op({ summary: 'Receipt as PDF with QR code', tags: ['Receipts'], auth: 'user' }) },
  '/receipts/verify/{id}': { get: op({ summary: 'PUBLIC receipt verification (no personal data)', tags: ['Receipts'], auth: 'none', params: ['h?'] }) },
  '/purposes': { get: op({ summary: 'Purposes (search, sort, paginate)', tags: ['Purposes'], auth: 'staff', params: ['q', 'sort', 'dir', 'page', 'pageSize'] }), post: op({ summary: 'Create a purpose', tags: ['Purposes'], auth: 'staff', body: 'name, description, whyNeeded, dataCategories[], retentionDays' }) },
  '/purposes/{id}': { get: op({ summary: 'Purpose with consent counts', tags: ['Purposes'], auth: 'staff' }), patch: op({ summary: 'Edit or activate/deactivate a purpose', tags: ['Purposes'], auth: 'staff' }), delete: op({ summary: 'Delete an unused, non-mandatory purpose (admin)', tags: ['Purposes'], auth: 'staff' }) },
  '/purposes/reorder': { post: op({ summary: 'Set the display order of all purposes', tags: ['Purposes'], auth: 'staff', body: 'ids[]' }) },
  '/policies': { get: op({ summary: 'Policy version timeline', tags: ['Policies'], auth: 'staff' }), post: op({ summary: 'Create a draft policy version', tags: ['Policies'], auth: 'staff', body: 'title, content' }) },
  '/policies/{id}': { get: op({ summary: 'One policy version', tags: ['Policies'], auth: 'staff' }), patch: op({ summary: 'Edit a draft (published versions are locked)', tags: ['Policies'], auth: 'staff' }) },
  '/policies/{id}/publish': { post: op({ summary: 'Publish a draft, optionally forcing re-consent', tags: ['Policies'], auth: 'staff', body: 'forceReconsent' }) },
  '/policies/diff': { get: op({ summary: 'Line diff between two policy versions', tags: ['Policies'], auth: 'staff', params: ['from', 'to'] }) },
  '/users': { get: op({ summary: 'Users (search, filter, sort, paginate)', tags: ['Users'], auth: 'staff' }), post: op({ summary: 'Create an account (returns a one-time temporary password)', tags: ['Users'], auth: 'staff' }) },
  '/users/{id}': { get: op({ summary: 'User detail: consents, receipts, timeline', tags: ['Users'], auth: 'staff' }), patch: op({ summary: 'Update name, city, status or role', tags: ['Users'], auth: 'staff' }) },
  '/users/{id}/erase': { post: op({ summary: 'Erase a principal (admin, irreversible)', tags: ['Users'], auth: 'staff' }) },
  '/users/bulk': { post: op({ summary: 'Bulk suspend, activate or remind', tags: ['Users'], auth: 'staff', body: 'ids[], action' }) },
  '/audit': { get: op({ summary: 'Append-only audit trail (filters, paging)', tags: ['Audit'], auth: 'staff', params: ['action', 'subject', 'from', 'to', 'page', 'pageSize'] }) },
  '/audit/verify': { get: op({ summary: 'Verify the SHA-256 hash chain; returns the first broken entry', tags: ['Audit'], auth: 'staff' }) },
  '/analytics/overview': { get: op({ summary: 'KPIs and recent activity', tags: ['Analytics'], auth: 'staff' }) },
  '/analytics/timeseries': { get: op({ summary: 'Daily grants, withdrawals and active consents', tags: ['Analytics'], auth: 'staff', params: ['days'] }) },
  '/analytics/by-purpose': { get: op({ summary: 'Consent state per purpose', tags: ['Analytics'], auth: 'staff' }) },
  '/analytics/funnel': { get: op({ summary: 'Viewed, granted, withdrew funnel', tags: ['Analytics'], auth: 'staff', params: ['days'] }) },
  '/analytics/heatmap': { get: op({ summary: 'Activity by weekday and hour (IST)', tags: ['Analytics'], auth: 'staff' }) },
  '/analytics/policy-impact': { get: op({ summary: 'Consent outcomes per policy version', tags: ['Analytics'], auth: 'staff' }) },
  '/analytics/report': { get: op({ summary: 'Compliance report (PDF)', tags: ['Analytics'], auth: 'staff' }) },
  '/api-keys': { get: op({ summary: 'List API keys (prefixes only)', tags: ['Developer'], auth: 'staff' }), post: op({ summary: 'Create an API key (shown once)', tags: ['Developer'], auth: 'staff', body: 'name' }) },
  '/api-keys/{id}': { delete: op({ summary: 'Revoke an API key', tags: ['Developer'], auth: 'staff' }) },
  '/webhooks': { get: op({ summary: 'Webhook endpoints with delivery counts', tags: ['Webhooks'], auth: 'staff' }), post: op({ summary: 'Create an endpoint (secret shown once)', tags: ['Webhooks'], auth: 'staff', body: 'name, url, events[]' }) },
  '/webhooks/{id}': { patch: op({ summary: 'Update an endpoint', tags: ['Webhooks'], auth: 'staff' }), delete: op({ summary: 'Delete an endpoint', tags: ['Webhooks'], auth: 'staff' }) },
  '/webhooks/{id}/test': { post: op({ summary: 'Send a signed test event now', tags: ['Webhooks'], auth: 'staff' }) },
  '/webhooks/{id}/deliveries': { get: op({ summary: 'Delivery log for an endpoint', tags: ['Webhooks'], auth: 'staff' }) },
  '/webhooks/deliveries': { post: op({ summary: 'Run the retry queue now', tags: ['Webhooks'], auth: 'staff' }) },
  '/webhooks/deliveries/{id}/retry': { post: op({ summary: 'Retry one delivery', tags: ['Webhooks'], auth: 'staff' }) },
  '/webhooks/receiver': { post: op({ summary: 'Built-in signed-webhook receiver (verifies HMAC)', tags: ['Webhooks'], auth: 'none', params: ['hook'] }) },
  '/notifications': { get: op({ summary: 'My notifications with unread count', tags: ['Notifications'], auth: 'user' }) },
  '/notifications/read-all': { post: op({ summary: 'Mark all notifications read', tags: ['Notifications'], auth: 'user' }) },
  '/notifications/{id}': { patch: op({ summary: 'Mark one notification read or unread', tags: ['Notifications'], auth: 'user' }) },
  '/maintenance': { post: op({ summary: 'Run expiry sweep, reminders and webhook retries', tags: ['Ops'], auth: 'staff' }) },
  '/search': { get: op({ summary: 'Global search (purposes, users)', tags: ['Ops'], auth: 'user', params: ['q'] }) },
};

const AUTH_LABEL: Record<Op['auth'], string> = {
  none: 'Public',
  user: 'Signed-in user (cookie or Bearer JWT)',
  staff: 'Staff role with capability (Bearer JWT)',
  apikey: 'API key (X-API-Key header)',
};

export function buildOpenApi(origin: string) {
  const paths: Record<string, unknown> = {};
  for (const [path, methods] of Object.entries(OPS)) {
    const entry: Record<string, unknown> = {};
    for (const [method, o] of Object.entries(methods)) {
      entry[method] = {
        summary: o.summary,
        tags: o.tags,
        description: `Auth: ${AUTH_LABEL[o.auth]}.${o.body ? ` Body: ${o.body}.` : ''}`,
        parameters: [
          ...path.match(/\{(\w+)\}/g)?.map((p) => ({ name: p.slice(1, -1), in: 'path', required: true, schema: { type: 'string' } })) ?? [],
          ...(o.params ?? []).map((p) => ({ name: p.replace('?', ''), in: 'query', required: !p.endsWith('?'), schema: { type: 'string' } })),
        ],
        responses: {
          '200': { description: 'Success' },
          '401': { description: 'Not signed in' },
          '403': { description: 'Role does not allow this action' },
          '422': { description: 'Validation failed' },
          '429': { description: 'Rate limited' },
        },
        security: o.auth === 'none' ? [] : o.auth === 'apikey' ? [{ apiKey: [] }] : [{ bearer: [] }],
      };
    }
    paths[`/api/v1${path}`] = entry;
  }
  return {
    openapi: '3.0.3',
    info: {
      title: 'ConsentGuard API',
      version: '1.0.0',
      description: 'Consent management API aligned with India\u2019s DPDP Act 2023. Errors use { error: { code, message, details?, requestId } }.',
    },
    servers: [{ url: origin }],
    components: {
      securitySchemes: {
        bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        apiKey: { type: 'apiKey', in: 'header', name: 'X-API-Key' },
      },
    },
    paths,
  };
}
