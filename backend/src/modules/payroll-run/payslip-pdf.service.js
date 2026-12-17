import PDFDocument from 'pdfkit';
import { numberToIndianWords } from './number-to-words.js';

function formatCurrency(amount) {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

function formatDate(date) {
  if (!date) return '';
  if (typeof date === 'string') return date.slice(0, 10);
  if (date instanceof Date) return date.toISOString().slice(0, 10);
  return String(date);
}

export async function renderPayslipPdf(payslip) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 45,
      });

      const chunks = [];
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', (err) => reject(err));

      const pageWidth = 595.28;
      const margin = 45;
      const contentWidth = pageWidth - margin * 2;
      const currency = payslip.currency || 'INR';
      const orgName = payslip.organization?.name || 'Paypeople Global Corp';

      // Top Header Banner
      doc.rect(margin, 40, contentWidth, 44).fill('#f8fafc');
      doc.strokeColor('#cbd5e1').lineWidth(0.75).rect(margin, 40, contentWidth, 44).stroke();

      doc.fillColor('#1e3a8a').fontSize(15).font('Helvetica-Bold');
      doc.text(orgName, margin + 12, 50, { width: 320, ellipsis: true });
      doc.fillColor('#64748b').fontSize(8.5).font('Helvetica');
      doc.text('Salary Statement / Confidential Payslip', margin + 12, 68);

      doc.fillColor('#0f172a').fontSize(14).font('Helvetica-Bold');
      doc.text('PAYSLIP', margin, 53, { align: 'right', width: contentWidth - 12 });

      // Employee & Pay Period Grid
      let y = 98;
      const col1X = margin;
      const col1ValX = margin + 92;
      const col2X = margin + 265;
      const col2ValX = margin + 358;

      const drawDetailRow = (label1, val1, label2, val2) => {
        doc.fontSize(9).font('Helvetica').fillColor('#64748b').text(label1, col1X, y);
        doc.font('Helvetica-Bold').fillColor('#0f172a').text(val1 || '—', col1ValX, y, { width: 162, ellipsis: true });
        doc.font('Helvetica').fillColor('#64748b').text(label2, col2X, y);
        doc.font('Helvetica-Bold').fillColor('#0f172a').text(val2 || '—', col2ValX, y, { width: 145, ellipsis: true });
        y += 16;
      };

      const periodStr = `${formatDate(payslip.period_start)} to ${formatDate(payslip.period_end)}`;
      drawDetailRow(
        'Employee Name:',
        payslip.employee_name || 'N/A',
        'Pay Period:',
        periodStr
      );
      drawDetailRow(
        'Employee ID:',
        payslip.employee_code || 'N/A',
        'Working Days:',
        `${payslip.working_days ?? payslip.worked_days ?? 0}`
      );
      drawDetailRow(
        'Designation:',
        payslip.designation || payslip.employee?.designation || '—',
        'Present Days:',
        `${payslip.present_days ?? payslip.worked_days ?? 0}`
      );
      drawDetailRow(
        'Department:',
        payslip.department || payslip.employee?.department || '—',
        'Leave Days:',
        `${payslip.leave_days ?? 0}`
      );
      drawDetailRow(
        'PAN Number:',
        payslip.pan_number || payslip.employee?.pan_number || 'Not Provided',
        'Payrun Status:',
        `${payslip.payrun?.name || 'Payroll'} (${payslip.status || 'PAID'})`
      );

      // Divider
      y += 6;
      doc.strokeColor('#cbd5e1').lineWidth(0.75).moveTo(margin, y).lineTo(margin + contentWidth, y).stroke();
      y += 12;

      // Line Table Header
      doc.rect(margin, y, contentWidth, 22).fill('#1e293b');
      doc.fillColor('#ffffff').fontSize(8.5).font('Helvetica-Bold');
      doc.text('CODE', margin + 8, y + 7);
      doc.text('COMPONENT', margin + 85, y + 7);
      doc.text('CATEGORY', margin + 275, y + 7);
      doc.text(`AMOUNT (${currency})`, margin, y + 7, { align: 'right', width: contentWidth - 10 });

      y += 24;
      doc.fontSize(9).font('Helvetica');
      const lines = payslip.lines || [];

      lines.forEach((line, index) => {
        if (y > 700) {
          doc.addPage();
          y = 50;
        }
        if (index % 2 === 1) {
          doc.rect(margin, y - 2, contentWidth, 18).fill('#f8fafc');
        }

        doc.fillColor('#1e293b').font('Helvetica');
        doc.text(line.code || '', margin + 8, y + 2);
        doc.text(line.name || '', margin + 85, y + 2, { width: 182, ellipsis: true });
        doc.text(line.category || '', margin + 275, y + 2);

        const isDeduction = (line.category || '').toUpperCase() === 'DEDUCTION' || Number(line.amount) < 0;
        doc.fillColor(isDeduction ? '#b91c1c' : '#1e293b');
        doc.text(formatCurrency(line.amount), margin, y + 2, { align: 'right', width: contentWidth - 10 });

        y += 18;
      });

      // Summary Box
      y += 12;
      doc.strokeColor('#cbd5e1').lineWidth(0.75).moveTo(margin, y).lineTo(margin + contentWidth, y).stroke();
      y += 12;

      const b = payslip.breakdown || {};
      // Left summary breakdown
      const leftSummaryY = y;
      doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#334155').text('SALARY SUMMARY', margin, leftSummaryY);
      doc.fontSize(8.5).font('Helvetica').fillColor('#475569');
      doc.text(`Basic + HRA: ${currency} ${formatCurrency((b.basic_salary || 0) + (b.hra || 0))}`, margin, leftSummaryY + 15);
      doc.text(`Allowances & Bonus: ${currency} ${formatCurrency((b.allowances || 0) + (b.bonus_earnings || 0))}`, margin, leftSummaryY + 28);
      doc.text(`Overtime Earnings: ${currency} ${formatCurrency(b.overtime_earnings || 0)}`, margin, leftSummaryY + 41);
      doc.text(`Tax & Other Deductions: ${currency} ${formatCurrency((b.tax_deduction || 0) + (b.other_deductions || 0))}`, margin, leftSummaryY + 54);

      // Right totals card
      const totalsWidth = 225;
      const totalsLeft = margin + contentWidth - totalsWidth;

      doc.fontSize(9).font('Helvetica');
      doc.fillColor('#475569').text('Gross Earnings:', totalsLeft, y);
      doc.fillColor('#0f172a').font('Helvetica-Bold').text(formatCurrency(payslip.gross), totalsLeft, y, {
        align: 'right',
        width: totalsWidth - 8,
      });

      y += 16;
      doc.fillColor('#475569').font('Helvetica').text('Total Deductions:', totalsLeft, y);
      doc.fillColor('#b91c1c').font('Helvetica-Bold').text(formatCurrency(payslip.deductions), totalsLeft, y, {
        align: 'right',
        width: totalsWidth - 8,
      });

      y += 16;
      doc.rect(totalsLeft - 4, y, totalsWidth + 4, 28).fill('#ecfdf5');
      doc.strokeColor('#a7f3d0').lineWidth(0.75).rect(totalsLeft - 4, y, totalsWidth + 4, 28).stroke();
      doc.fillColor('#065f46').fontSize(10.5).font('Helvetica-Bold');
      doc.text('NET PAYABLE:', totalsLeft + 4, y + 8);
      doc.text(`${currency} ${formatCurrency(payslip.net)}`, totalsLeft, y + 8, {
        align: 'right',
        width: totalsWidth - 8,
      });

      y = Math.max(y + 40, leftSummaryY + 78);

      // Amount in Words
      const words = numberToIndianWords(payslip.net);
      doc.rect(margin, y, contentWidth, 24).fill('#f8fafc');
      doc.strokeColor('#e2e8f0').lineWidth(0.5).rect(margin, y, contentWidth, 24).stroke();
      doc.fillColor('#475569').fontSize(8.5).font('Helvetica-Oblique');
      doc.text(`Amount in words: ${words}`, margin + 8, y + 7, { width: contentWidth - 16 });

      // Static Bottom Footer
      const footerY = 785;
      doc.strokeColor('#f1f5f9').lineWidth(0.5);
      doc.moveTo(margin, footerY - 8).lineTo(margin + contentWidth, footerY - 8).stroke();
      const generatedOn = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
      doc.fillColor('#94a3b8').fontSize(7.5).font('Helvetica');
      doc.text(`System-generated payslip by ${orgName} on ${generatedOn}`, margin, footerY, {
        align: 'center',
        width: contentWidth,
      });

      doc.end();
    } catch (error) {
      reject(error);
    }
  });
}
