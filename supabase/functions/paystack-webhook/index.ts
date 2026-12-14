import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { confirmPaystackPayment, validPaystackSignature } from '../_shared/paystack.js';

const secret = Deno.env.get('PAYSTACK_SECRET_KEY') ?? '';
const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const raw = await req.text();
  if (!await validPaystackSignature(raw, req.headers.get('x-paystack-signature'), secret)) {
    return new Response('Invalid signature', { status: 401 });
  }
  try {
    const event = JSON.parse(raw);
    if (event.event === 'charge.success' && typeof event.data?.reference === 'string') {
      const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
      await confirmPaystackPayment(supabase, secret, event.data.reference);
    }
    return new Response('ok');
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('paystack-webhook failed', { message });
    // An unknown reference belongs to another product; retrying cannot help.
    return new Response(message, { status: message === 'Order not found' ? 200 : 500 });
  }
});
