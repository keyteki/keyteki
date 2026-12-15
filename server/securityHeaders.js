const helmet = require('helmet');

const hcaptcha = ['https://hcaptcha.com', 'https://*.hcaptcha.com'];
// The DSN's ingest host redirects the report dialog's script here, and the dialog posts the report back here
const sentryReportDialog = 'https://sentry.io/api/embed/error-page/';

function sentryReportUri(dsn) {
    try {
        const url = new URL(dsn);
        const projectId = url.pathname.replace(/^\/+/, '');
        if (!url.username || !projectId) {
            return undefined;
        }

        return `${url.protocol}//${url.host}/api/${projectId}/security/?sentry_key=${url.username}`;
    } catch {
        return undefined;
    }
}

function sentryReportDialogUrl(dsn) {
    try {
        return `${new URL(dsn).origin}/api/embed/error-page/`;
    } catch {
        return undefined;
    }
}

function securityHeaders({ isDeveloping, sentryDsn }) {
    // The browser default, rather than helmet's no-referrer, so third parties such as hCaptcha still see our origin
    const referrerPolicy = { policy: 'strict-origin-when-cross-origin' };

    if (isDeveloping) {
        // Vite's dev server injects inline scripts and connects to its HMR socket, which a policy would block
        return helmet({ contentSecurityPolicy: false, referrerPolicy });
    }

    const directives = {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'self'"],
        formAction: ["'self'"],
        scriptSrc: ["'self'", ...hcaptcha],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', ...hcaptcha],
        fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'blob:'],
        // Older Safari doesn't treat same-host wss: as 'self'
        connectSrc: [
            "'self'",
            (req) => `wss://${req.hostname}`,
            'https://*.sentry.io',
            ...hcaptcha
        ],
        frameSrc: hcaptcha,
        workerSrc: ["'self'", 'blob:'],
        manifestSrc: ["'self'"]
    };

    const reportDialogUrl = sentryDsn && sentryReportDialogUrl(sentryDsn);
    if (reportDialogUrl) {
        directives.scriptSrc.push(reportDialogUrl, sentryReportDialog);
        directives.connectSrc.push(sentryReportDialog);
    }

    const reportUri = sentryDsn && sentryReportUri(sentryDsn);
    if (reportUri) {
        directives.reportUri = [reportUri];
    }

    return helmet({
        contentSecurityPolicy: {
            useDefaults: false,
            reportOnly: true,
            directives
        },
        referrerPolicy
    });
}

module.exports = { securityHeaders, sentryReportUri };
