const { securityHeaders } = require('../../server/securityHeaders.js');

function scriptSources(sentryDsn) {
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
        .find((directive) => directive.startsWith('script-src '))
        .split(' ')
        .slice(1);
}

describe('securityHeaders', function () {
    const withoutSentry = ["'self'", 'https://hcaptcha.com', 'https://*.hcaptcha.com'];

    it("should allow the script for Sentry's crash report dialog", function () {
        expect(scriptSources('https://key@o1.ingest.us.sentry.io/2')).toEqual([
            ...withoutSentry,
            'https://o1.ingest.us.sentry.io/api/embed/error-page/'
        ]);
    });

    it('should not allow any Sentry script without a valid DSN', function () {
        expect(scriptSources(undefined)).toEqual(withoutSentry);
        expect(scriptSources('not a url')).toEqual(withoutSentry);
    });
});
