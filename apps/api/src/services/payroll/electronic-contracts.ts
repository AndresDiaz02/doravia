/** Internal synthetic DTO, NOT a DIAN XML schema or provider API. */
import {money} from './calculation.js';
import {decimal} from '../../lib/valuation-decimal.js';
export const ELECTRONIC_PAYROLL_VERSION='nom004-synthetic-v1';
export function payrollDocumentTotals(c:Record<string,any>){
 if(c.approval_ready===false||Array.isArray(c.approval_blockers)&&c.approval_blockers.length)throw Error('NOM004_UNKNOWN_CALCULATION');
 const earned=money(c.earnings),transport=money(c.transport),deducted=money(c.deductions),net=money(c.net);
 if(money(c.health)+money(c.pension)+money(c.retention)+money(c.other_deductions)!==deducted)throw Error('NOM004_DEDUCTION_MISMATCH');
 if(earned+transport-deducted!==net)throw Error('NOM004_INCONSISTENT_TOTALS');
 if(!Array.isArray(c.lines)||c.lines.some((l:any)=>!l||typeof l.kind!=='string'||typeof l.amount!=='string'))throw Error('NOM004_CONCEPTS_REQUIRED');
 return{earned:decimal(earned+transport),deducted:decimal(deducted),net:decimal(net),currency:'COP',source:'approved_deterministic_calculation',provider_mapping_verified:false};
}
export function adjustmentMode(value:unknown){if(value!=='replace'&&value!=='delete')throw Error('NOM004_ADJUSTMENT_MODE_REQUIRED');return value;}
export function payrollIdentity(value:unknown,label:string){if(typeof value!=='string'||!value.trim()||value.length>200||/[\u0000-\u001f]/.test(value))throw Error('NOM004_'+label+'_IDENTIFICATION_REQUIRED');return value.trim();}
