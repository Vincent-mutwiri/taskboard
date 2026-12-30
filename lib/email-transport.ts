import nodemailer from 'nodemailer';

let cached: nodemailer.Transporter | null = null;

/**
 * True when required SMTP env vars are present (same rules as startup validation).
 */
export function isSmtpConfigured(): boolean {
    return Boolean(
        process.env.SMTP_HOST?.trim() &&
            process.env.SMTP_USER?.trim() &&
            process.env.SMTP_PASS &&
            process.env.SMTP_FROM_EMAIL?.trim()
    );
}

/**
 * Singleton SMTP transporter (Nodemailer) using env configuration.
 * Port 587: STARTTLS (requireTLS). Port 465: implicit TLS (secure).
 */
export function getSmtpTransporter(): nodemailer.Transporter {
    if (cached) {
        return cached;
    }
    if (!isSmtpConfigured()) {
        throw new Error('SMTP is not configured (missing SMTP_HOST, SMTP_USER, SMTP_PASS, or SMTP_FROM_EMAIL)');
    }
    const port = parseInt(process.env.SMTP_PORT || '587', 10);
    cached = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port,
        secure: port === 465,
        requireTLS: port === 587,
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
        },
    });
    return cached;
}
