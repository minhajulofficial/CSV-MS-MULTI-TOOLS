import { collection, doc, getDocs, query, where, orderBy, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase/config';

export async function listUserInvoices(userId) {
  const q = query(collection(db, 'invoices'), where('userId', '==', userId), orderBy('createdAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function getInvoice(invoiceId) {
  const snap = await getDocs(query(collection(db, 'invoices'), where('id', '==', invoiceId)));
  return snap.docs[0]?.data() || null;
}

export function downloadInvoice(invoice) {
  const win = window.open('', '_blank');
  if (!win) return;
  win.document.write(`
    <html><head><title>Invoice ${invoice.id}</title>
    <style>body{font-family:Inter,sans-serif;padding:40px;color:#111}h1{font-size:20px}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border:1px solid #ddd;padding:8px;font-size:12px;text-align:left}th{background:#f3f4f6}</style>
    </head><body>
    <h1>Invoice ${invoice.id}</h1>
    <p><strong>${invoice.userName || ''}</strong> &lt;${invoice.userEmail || ''}&gt;</p>
    <p>Plan: ${invoice.planName} | Period: ${invoice.periodStart ? new Date(invoice.periodStart).toLocaleDateString() : ''} – ${invoice.periodEnd ? new Date(invoice.periodEnd).toLocaleDateString() : 'Lifetime'} | Amount: ${invoice.currency} ${invoice.amount}</p>
    <table><tr><th>Field</th><th>Value</th></tr>
    <tr><td>Invoice Number</td><td>${invoice.id}</td></tr>
    <tr><td>Payment ID</td><td>${invoice.paymentId || ''}</td></tr>
    <tr><td>Transaction</td><td>${invoice.transactionId || ''}</td></tr>
    <tr><td>Status</td><td>${invoice.status || ''}</td></tr>
    <tr><td>Date</td><td>${invoice.createdAt?.toDate ? invoice.createdAt.toDate().toLocaleString() : ''}</td></tr>
    </table>
    <p style="margin-top:24px"><button onclick="window.print()">Print</button></p>
    </body></html>
  `);
  win.document.close();
}
