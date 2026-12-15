import { it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { COM004_FOUNDER_CANDIDATE as c, LAUNCH_CATALOG as old, commercialCatalog, catalogPrice } from '@workspace/shared';

const items = [...c.offers,...c.packages];
it('keeps the 19 conditional prices and 38 cycles consistent with the decision table', () => {
  const decision = readFileSync(new URL('../../../../docs/COM-004-DECISION.md', import.meta.url),'utf8');
  const rows = [...decision.matchAll(/^\| `([a-z0-9_]+)` \| [^|]+ \| ([0-9.]+) \| ([0-9.]+) \|/gm)];
  expect(rows).toHaveLength(19);
  expect(c.offers).toHaveLength(15);
  expect(c.packages).toHaveLength(4);
  expect(new Set(items.map(p=>p.sku)).size).toBe(19);
  expect(items.map(p=>[p.sku,p.monthly_cop,p.annual_cop])).toEqual(
    rows.map(([,sku,m,y])=>[sku,Number(m.replaceAll('.','')),Number(y.replaceAll('.',''))]));
  expect(c).toMatchObject({active:false,live_payments_enabled:false,trial_days:7,trial_activation_enabled:false,
    annual_price_months:10,annual_service_months:12,free_signup_enabled:false,deferred_skus:['origen'],
    commission:{maximum_bps:600,eligible_service_months:6,margin_required:true,automatic_settlement_enabled:false},
    profitability:{minimum_bps:7000,target_bps:8000,individual_review_required:true,aggregate_override:false},
    ai:{included:true,limited_credits_only:true,provider_enabled:false},hiring:'deferred_until_stable_revenue'});
  for (const p of items) {
    expect(p.sku).not.toBe('origen');
    expect(p.annual_cop).toBe(10*p.monthly_cop);
    expect(p).toMatchObject({active:false,purchasable:false,ai_credits:null,fiscal_quota:null});
    for (const cycle of ['mensual','anual'] as const) {
      const direct = p.sku==='origen_24' && cycle==='mensual';
      expect(Object.isFrozen(p[cycle])).toBe(true);
      expect(p[cycle]).toMatchObject({activation_enabled:false,individual_margin_verified:false,direct_only:direct,
        price_cop:cycle==='mensual'?p.monthly_cop:p.annual_cop,commission_cap_bps:direct?0:600});
    }
    for(const sku of p.components) expect(c.offers.some(o=>o.sku===sku)).toBe(true);
  }
});
it('preserves the historical digest source and excludes the decision from the live price resolver',()=>{
  expect(c.based_on).toBe(old.version);
  expect(catalogPrice('origen_24','mensual',old.version)).toBe(12900);
  expect(()=>commercialCatalog(c.version)).toThrow('CATALOG_VERSION_UNKNOWN');
  expect(()=>catalogPrice('origen_24','mensual',c.version)).toThrow('CATALOG_VERSION_UNKNOWN');
});

it('matches all prices in the offline preview without sales controls', () => {
  const preview = readFileSync(new URL('../../../../docs/LAUNCH-001/landing.html', import.meta.url), 'utf8');
  const cards = [...preview.matchAll(/<article data-sku="(\w+)">.*?<strong>([\d.]+) al mes<\/strong>([\d.]+) al año/g)];
  expect(cards.map(([, sku, month, year]) => [sku, Number(month.replaceAll('.', '')), Number(year.replaceAll('.', ''))]))
    .toEqual(items.map(p => [p.sku, p.monthly_cop, p.annual_cop]));
  expect(preview).not.toMatch(/<(script|form|button|input)\b|href="[^#]/i);
});
