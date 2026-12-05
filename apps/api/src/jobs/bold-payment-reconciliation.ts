import {registerOperationalCron}from'../ops/jobs.js';
import{reconcileBoldPayments}from'../services/bold-payment-integrity.service.js';
export function iniciarCronBoldPayments(){return registerOperationalCron('payments','* * * * *',()=>reconcileBoldPayments({poll:process.env.BOLD_PAYMENT_POLLING_ENABLED==='true'}));}
