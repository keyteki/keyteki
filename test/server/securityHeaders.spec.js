const { securityHeaders } = require('../../server/securityHeaders.js');

function sources(sentryDsn, directiveName) {
    const headers = {};
    const res = {
        removeHeader: () => {},
        setHeader: (name, value) => {
            headers[name.toLowerCase()] = value;
        }
    };

    securityHeaders({ isDeveloping: false, sentryDsn })({ hostname: 'example.com' }, res, () => {});

    return headers['content-security-policy-report-only']
        .split(';')
        .find((directive) => directive.startsWith(`${directiveName} `))
        .split(' ')
        .slice(1);
}

describe('securityHeaders', function () {
    const scriptsWithoutSentry = ["'self'", 'https://hcaptcha.com', 'https://*.hcaptcha.com'];
    const connectionsWithoutSentry = [
        "'self'",
        'wss://example.com',
        'https://*.sentry.io',
        'https://hcaptcha.com',
        'https://*.hcaptcha.com'
    ];

    it("should allow Sentry's crash report dialog, from the DSN's host and the host it redirects to", function () {
        const dsn = 'https://key@o1.ingest.us.sentry.io/2';

        expect(sources(dsn, 'script-src')).toEqual([
            ...scriptsWithoutSentry,
            'https://o1.ingest.us.sentry.io/api/embed/error-page/',
            'https://sentry.io/api/embed/error-page/'
        ]);
        expect(sources(dsn, 'connect-src')).toEqual([
            ...connectionsWithoutSentry,
            'https://sentry.io/api/embed/error-page/'
        ]);
    });

    it("should not allow Sentry's crash report dialog without a valid DSN", function () {
        for (const dsn of [undefined, 'not a url']) {
            expect(sources(dsn, 'script-src')).toEqual(scriptsWithoutSentry);
            expect(sources(dsn, 'connect-src')).toEqual(connectionsWithoutSentry);
        }
    });
});
