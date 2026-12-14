import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { confirmPaystackPayment } from '../_shared/paystack.js';

const PAYSTACK_SECRET = Deno.env.get('PAYSTACK_SECRET_KEY') ?? '';
const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const json = (status: number, payload: Record<string, unknown>) =>
  new Response(JSON.stringify(payload), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const { action, reference: returnedReference, planId, channel, phone, callbackUrl, promoCode } = await req.json();

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return json(401, { error: 'Unauthorized' });

    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    const { data: { user } } = await supabase.auth.getUser(authHeader.replace('Bearer ', ''));
    if (!user) return json(401, { error: 'Invalid token' });

    // The learner is back from Paystack: confirm now rather than waiting for the webhook.
    if (action === 'verify') {
      const { data: order } = await supabase.from('paystack_orders').select('reference')
        .eq('reference', String(returnedReference ?? '')).eq('user_id', user.id).maybeSingle();
      if (!order) return json(404, { error: 'Payment record not found.' });
      if (!PAYSTACK_SECRET) return json(503, { error: 'Payment verification is unavailable.' });
      return json(200, { state: await confirmPaystackPayment(supabase, PAYSTACK_SECRET, order.reference) });
    }

    const reference = `nursefaculty-${user.id.slice(0, 8)}-${crypto.randomUUID()}`;
    const { data: order, error: orderError } = await supabase.rpc('create_paystack_order', {
      p_user: user.id,
      p_reference: reference,
      p_plan_key: String(planId ?? ''),
      p_code: promoCode ?? null,
      p_payments_available: Boolean(PAYSTACK_SECRET),
    });
    if (orderError) throw orderError;
    if (order.error) return json(400, { error: order.error });
    if (order.activated) return json(200, { activated: true, planName: order.plan_name });

    const body: Record<string, unknown> = {
      email: user.email,
      amount: order.amount_minor,
      currency: 'GHS',
      reference,
      metadata: {
        supabase_user_id: user.id,
        plan_id: planId,
        plan_name: order.plan_name,
        promo_code: order.code,
        promo_id: order.promo_id,
        original_amount_usd: order.original_usd,
        discount_amount_usd: order.discount_usd,
        final_amount_usd: order.final_usd,
      },
      callback_url: callbackUrl ?? 'https://nursefaculty.org/?checkout=paystack',
    };

    // Mobile Money channels: mtn, vodafone, tigo
    if (channel && phone) {
      body.mobile_money = { phone, provider: channel };
    }

    const paystackRes = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${PAYSTACK_SECRET}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const result = await paystackRes.json();
    if (!result.status) {
      // Release the promo hold straight away; no payment can follow this reference.
      await supabase.from('promo_redemptions').update({ status: 'cancelled' })
        .eq('provider_reference', reference).eq('status', 'applied');
      console.error('Paystack initialization failed', { message: result.message });
      return json(502, { error: 'Paystack could not start the payment. Please try again.' });
    }

    return json(200, { url: result.data.authorization_url, reference: result.data.reference });
  } catch (err) {
    console.error('create-paystack-order failed', { message: err instanceof Error ? err.message : String(err) });
    return json(500, { error: 'Payment could not be started. Please try again.' });
  }
});
