const nodemailer = require('nodemailer');

const inrFormatter = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
});

function formatINR(amount) {
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount)) {
        return `INR ${amount}`;
    }
    return inrFormatter.format(numericAmount);
}

function createTransporter() {
    return nodemailer.createTransport({
        service: 'gmail',
        auth: {
            user: process.env.EMAIL_USER,
            pass: process.env.EMAIL_APP_PASSWORD
        }
    });
}

async function sendTransactionEmailSafe(
    userEmail,
    name,
    amount,
    fromAccount,
    toAccount,
    transactionId
) {
    try {
        if (!userEmail) {
            console.warn('sendTransactionEmailSafe skipped: missing userEmail');
            return { sent: false, skipped: true, reason: 'missing userEmail' };
        }

        const formattedAmount = formatINR(amount);
        const subject = `Transaction Notification - ${formattedAmount}`;
        const text = [
            `Hello ${name || 'Customer'},`,
            '',
            `Your transaction of ${formattedAmount} has been processed.`,
            `Transaction ID: ${transactionId}`,
            `From Account: ${fromAccount}`,
            `To Account: ${toAccount}`,
            'Currency: INR'
        ].join('\n');

        const html = [
            `<p>Hello ${name || 'Customer'},</p>`,
            `<p>Your transaction of <strong>${formattedAmount}</strong> has been processed.</p>`,
            '<ul>',
            `<li><strong>Transaction ID:</strong> ${transactionId}</li>`,
            `<li><strong>From Account:</strong> ${fromAccount}</li>`,
            `<li><strong>To Account:</strong> ${toAccount}</li>`,
            '<li><strong>Currency:</strong> INR</li>',
            '</ul>'
        ].join('');

        const transporter = createTransporter();
        const info = await transporter.sendMail({
            from: `"BANk TRANSACTION" <${process.env.EMAIL_USER}>`,
            to: userEmail,
            subject,
            text,
            html
        });

        console.log('Transaction email sent safely: %s', info.messageId);
        return { sent: true, messageId: info.messageId };
    } catch (error) {
        console.error('sendTransactionEmailSafe caught SMTP error:', error.message);
        return { sent: false, error: error.message };
    }
}

module.exports = { sendTransactionEmailSafe };
