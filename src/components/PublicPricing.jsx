import React, { useEffect, useState } from 'react';
import { supabase } from '../services/supabase';
import { formatGhs } from '../utils/money';

// Short descriptions for the public page, by plan name. A plan without one shows its price and length only.
const SUMMARIES = {
  'explorer pass': '150 practice questions, 1 CAT exam and a 7-day study planner.',
  '30-day pass': '2,000+ questions, unlimited practice and 5 CAT exams.',
  '90-day success plan': 'The full question bank, unlimited CAT and readiness exams, and detailed analytics.',
  '180-day master plan': 'Everything in the 90-day plan for longer, with access to live classes when scheduled.',
  '365-day faculty pass': 'A full year of access, including new questions added during your membership.',
};

export default function PublicPricing({ onChoose }) {
  const [plans, setPlans] = useState([]);

  useEffect(() => {
    let active = true;
    Promise.resolve(supabase?.rpc('public_plans'))
      .then((result) => { if (active && Array.isArray(result?.data)) setPlans(result.data); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  if (!plans.length) return null;

  return (
    <section className="public-pricing" id="pricing">
      <div className="public-section-heading">
        <span className="eyebrow">Plans and prices</span>
        <h2>Start free, upgrade when you are ready</h2>
        <p>Prices are in US dollars. Payments are charged in Ghana cedis at the rate shown.</p>
      </div>
      <div className="public-plan-grid">
        {plans.map((plan) => {
          const price = Number(plan.price_usd);
          const summary = SUMMARIES[String(plan.name).trim().toLowerCase()];
          return (
            <article key={`${plan.audience}-${plan.name}`}>
              <h3>{plan.name}</h3>
              <strong>{price > 0 ? `$${price}` : 'Free'}</strong>
              <small>{price > 0 ? `for ${plan.duration_days} days · ${formatGhs(price)}` : 'No payment needed'}</small>
              {summary && <p>{summary}</p>}
              <a href="#signin" onClick={onChoose}>{price > 0 ? 'Create account' : 'Start free'}</a>
            </article>
          );
        })}
      </div>
    </section>
  );
}
