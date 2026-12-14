// Shared by create-paystack-order (learner returns from Paystack) and paystack-webhook.
// A payment is only accepted after asking Paystack directly; callers' claims are not trusted.

export async function confirmPaystackPayment(supabase, secret, reference, fetchImpl = fetch) {
  const response = await fetchImpl('https://api.paystack.co/transaction/verify/' + encodeURIComponent(reference), {
    headers: { Authorization: `Bearer ${secret}` },
  });
  const result = await response.json();
  if (!response.ok || !result?.status) throw new Error('paystack_verification_failed');
  const data = result.data;
  if (data?.status !== 'success' || data.reference !== reference) return data?.status ?? 'unknown';
  // requested_amount excludes any fee passed on to the customer.
  const { data: state, error } = await supabase.rpc('settle_paystack_order', {
    p_reference: reference,
    p_amount_minor: data.requested_amount ?? data.amount,
    p_currency: data.currency,
  });
  if (error) throw new Error(error.message);
  return state;
}

export async function validPaystackSignature(rawBody, signature, secret) {
  if (!secret || !signature) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-512' }, false, ['sign']);
  const digest = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(rawBody)));
  const expected = Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
  if (expected.length !== signature.length) return false;
  let difference = 0;
  for (let i = 0; i < expected.length; i++) difference |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  return difference === 0;
}
