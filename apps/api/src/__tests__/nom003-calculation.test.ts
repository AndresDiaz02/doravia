import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { commonIncapacity, labourIncapacity, combinedPremium, retention383, indefiniteIndemnity } from '../services/payroll/nom003/rules.js';
import { calculateCandidate } from '../services/payroll/nom003/calculation.js';
import { context, facts, absence } from './helpers/nom003-fixture.js';
import { policy } from './helpers/payroll-fixture.js';
const corpus = JSON.parse(readFileSync(new URL('../../../../docs/payroll/NOM-003-INDEPENDENT-CORPUS.json', import.meta.url), 'utf8'));
const input = () => ({ salary: '2000000', from: '2026-11-01', to: '2026-11-30', policy, novelties: [], contract_type: 'indefinido', facts: facts(), max_days: 30, context: context() });
describe('NOM003 independent rational corpus', () => {
    for (const c of corpus.common)
        it('common ' + c.derivation, () => expect(commonIncapacity(c.base, c.minimum, c.days, c.prior)).toMatchObject({ amount: c.amount, employer_amount: c.employer, EPS_amount: c.EPS }));
    for (const c of corpus.retention)
        it('retention ' + c.derivation, () => expect(retention383(c.base, c.uvt, 2026).amount).toBe(c.amount));
    for (const c of corpus.combined)
        it('combined ' + c.kind + c.date, () => expect(combinedPremium({ salary: '2000000', monthly_hours: '210', hours: '1', date: c.date, kind: c.kind, ordinary_base_already_paid: true, review: 'SYNTHETIC classified attendance' })).toMatchObject({ amount: c.amount, percentage: c.percentage }));
    it('labour100% reviewed base', () => expect(labourIncapacity('3000000', 3).amount).toBe('300000.00'));
    it('common >180 remains blocked', () => expect(() => commonIncapacity('3000000', '1000000', 3, 179)).toThrow('REVIEW_REQUIRED'));
    it('normal reviewed net/provisions independently matches 2m+100k-160k', () => { const r = calculateCandidate(input()); expect(r.net).toBe('1940000.00'); expect(r.approval_ready).toBe(true); expect(r.provisions.provision_prima).toBe('175000.00'); });
    for (const [kind, earnings] of [['paid_leave', '2000000.00'], ['unpaid_leave', '1800000.00'], ['common_incapacity', '1933333.33'], ['labour_incapacity', '2000000.00'], ['maternity', '2000000.00'], ['paternity', '2000000.00']] as const)
        it(kind + ' reviewed replacement', () => { const i = input(); i.context.absences = [absence(kind)]; i.context.transport.days = 27; const r = calculateCandidate(i); expect(r.earnings).toBe(earnings); expect(r.transport).toBe('90000.00'); });
    it('unknown medical base propagates null net, never zero', () => { const i = input(); i.context.absences = [{ ...absence('common_incapacity'), base_monthly: null }]; i.context.transport.days = 27; const r = calculateCandidate(i); expect(r.earnings).toBeNull(); expect(r.net).toBeNull(); expect(r.approval_ready).toBe(false); });
    it('unknown pension selection keeps contributions null', () => { const i = input(); i.context.contributions.regime = 'unknown'; const r = calculateCandidate(i); expect(r.pension).toBeNull(); expect(r.net).toBeNull(); expect(r.approval_blockers).toContain('PENSION_REGIME_AND_IBC_REVIEW_REQUIRED'); });
    it('unknown IBC is not zero', () => { const i = input(); i.context.contributions.ibc.health = null; expect(calculateCandidate(i).health).toBeNull(); });
    it('overlapping absence rejected', () => { const i = input(); i.context.absences = [absence('paid_leave'), { ...absence('unpaid_leave'), id: 'b' }]; expect(() => calculateCandidate(i)).toThrow('OVERLAPPING'); });
    it('accident day excluded', () => { const i = input(); i.context.absences = [{ ...absence('labour_incapacity'), accident_date: '2026-11-01' }]; expect(() => calculateCandidate(i)).toThrow('ACCIDENT_DAY'); });
    it('parental special entitlement remains unknown', () => { const i = input(); i.context.absences = [{ ...absence('maternity'), entitlement_days: 140 }]; i.context.transport.days = 27; expect(calculateCandidate(i).net).toBeNull(); });
    it('vacation has explicit dated consumption', () => { const i = input(); i.context.absences = [absence('vacation')]; i.context.transport.days = 27; const r = calculateCandidate(i); expect(r.vacation_consumed_days).toBe('2.00'); expect(r.vacation_usage_events).toEqual([{ date: '2026-11-02', days: '1.00', kind: 'enjoyed' }, { date: '2026-11-03', days: '1.00', kind: 'enjoyed' }]); });
    it('vacation cannot overspend known opening', () => { const i = input(); i.context.absences = [absence('vacation')]; i.context.transport.days = 27; i.context.vacation.opening_days = '1'; expect(() => calculateCandidate(i)).toThrow('BALANCE_EXCEEDED'); });
    it('compensated vacation over half ordinary annual entitlement blocked', () => { const i = input(); i.context.vacation.compensated_days = '8'; expect(calculateCandidate(i).net).toBeNull(); });
    it('IBC cap rejected', () => { const i = input(); i.context.contributions.ibc.health = '26000000'; expect(() => calculateCandidate(i)).toThrow('IBC_CAP'); });
    it('legacy extra solidarity bands remain blocked', () => { const i = input(); i.context.contributions.ibc.pension = '16000000'; expect(calculateCandidate(i).solidarity).toBeNull(); });
    it('1% solidarity four-minimum candidate only', () => { const i = input(); i.context.contributions.ibc.pension = '4000000'; expect(calculateCandidate(i).solidarity).toBe('40000.00'); });
    it('no exemption inferred from salary', () => { const i = input(); i.context.contributions.exempt = null; expect(calculateCandidate(i).employer.health_employer).toBeNull(); });
    it('combined and ordinary overtime share daily cap', () => { const i: any = input(); i.novelties = [{ id: 'x', kind: 'extra_day', date: '2026-11-08', amount: null, hours: '2', reference: 'reviewed ordinary extra' }]; i.context.combined_hours = [{ id: 'y', kind: 'extra_day_rest', date: '2026-11-08', hours: '1', monthly_hours: '210', ordinary_base_already_paid: true, review: 'reviewed rest' }]; expect(() => calculateCandidate(i)).toThrow('OVERTIME_LIMIT'); });
    it('indefinite first year below10 minimum is30days', () => expect(indefiniteIndemnity({ salary: '2000000', minimum: '1000000', service_days: 180, contract_start: '2026-01-01', termination_date: '2026-06-30', cause: 'without_just_cause', special_protection_review: 'SYNTHETIC no protection determined', review: 'SYNTHETIC reviewed service convention' }).amount).toBe('2000000.00'));
    it('indefinite extra half year below10 minimum adds10days', () => expect(indefiniteIndemnity({ salary: '2000000', minimum: '1000000', service_days: 540, contract_start: '2025-01-01', termination_date: '2026-06-30', cause: 'without_just_cause', special_protection_review: 'SYNTHETIC reviewed protected status', review: 'SYNTHETIC reviewed service days' }).amount).toBe('2666666.67'));

    it('unknown vacation compensation keeps earnings and net null',()=>{const i=input();i.context.vacation.compensated_days=null;const r=calculateCandidate(i);expect(r.earnings).toBeNull();expect(r.net).toBeNull();});
    it('full February absence with payroll/calendar mismatch remains blocked',()=>{const i=input();i.from='2026-02-01';i.to='2026-02-28';i.context.absences=[{...absence('common_incapacity',28),from:i.from,to:i.to}];expect(()=>calculateCandidate(i)).toThrow('ABSENCE_DAYS_INVALID');});
    it('new pension system date remains explicitly blocked',()=>{const i=input();i.from='2027-04-01';i.to='2027-04-30';i.policy={...policy,from:'2027-01-01',to:'2027-12-31'};const r=calculateCandidate(i);expect(r.net).toBeNull();expect(r.approval_blockers).toContain('PENSION_2027_TRANSITION_REVIEW_REQUIRED');});
    it('known prior vacation consumption cannot be spent again',()=>{const i=input();i.context.absences=[absence('vacation')];i.context.transport.days=27;i.context.vacation.opening_days='2';expect(()=>calculateCandidate({...i,known_vacation_used:'1'})).toThrow('BALANCE_EXCEEDED');});
    it('negative annual interest adjustment remains null',()=>{const i=input();i.facts.interest_already_accrued='2000';const r=calculateCandidate(i);expect(r.provisions.provision_interest).toBeNull();expect(r.approval_ready).toBe(false);});
    it('unknown retention base never becomes zero',()=>{const i=input();i.context.retention.mode='table383';i.context.retention.base=null;expect(calculateCandidate(i).retention).toBeNull();});
    it('vacation cash compensation requires agreement',()=>{const i=input();i.context.vacation.compensated_days='5';expect(calculateCandidate(i).net).toBeNull();});
    it('combined premium refuses unpaid ordinary-base ambiguity',()=>expect(()=>combinedPremium({salary:'2000000',monthly_hours:'210',hours:'1',date:'2026-11-08',kind:'night_rest',ordinary_base_already_paid:false,review:'SYNTHETIC'})).toThrow('CLASSIFICATION'));


 it('a zero certified replacement base is rejected instead of hiding unknown benefit',()=>{const i=input();i.context.absences=[{...absence('labour_incapacity'),base_monthly:'0'}];expect(()=>calculateCandidate(i)).toThrow('POSITIVE_REVIEWED_BASE');});
 it('indemnity service cannot exceed physically plausible contract dates',()=>expect(()=>indefiniteIndemnity({salary:'2000000',minimum:'1000000',service_days:3600,contract_start:'2026-01-01',termination_date:'2026-06-30',cause:'without_just_cause',special_protection_review:'SYNTHETIC',review:'SYNTHETIC'})).toThrow('REGIME_REVIEW_REQUIRED'));

});
