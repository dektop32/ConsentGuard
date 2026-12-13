import { prisma } from '@/lib/db';
import { handle, ok, ApiError } from '@/lib/http';
import { verifySignature } from '@/lib/webhook-signing';

/**
 * Built-in test receiver. It verifies the HMAC signature with the endpoint's
 * secret, the same way a real partner would, and reports the result.
 * Public on purpose: the signature is the authentication.
 */
export const POST = handle(async (req) => {
  const hookId = new URL(req.url).searchParams.get('hook') ?? '';
  const hook = hookId ? await prisma.webhook.findUnique({ where: { id: hookId } }) : null;
  if (!hook) throw new ApiError(404, 'UNKNOWN_HOOK', 'Unknown webhook endpoint.');
  const body = await req.text();
  const sig = req.headers.get('x-consentguard-signature') ?? '';
  const result = verifySignature(hook.secret, sig, body);
  if (!result.valid) throw new ApiError(401, 'BAD_SIGNATURE', result.reason ?? 'Signature check failed.');
  return ok({ received: true, verified: true });
});
