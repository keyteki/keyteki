// Raise this when the terms change in a way players must agree to again
const CurrentTermsVersion = 1;

const mustAcceptTerms = (termsVersion) => (termsVersion || 0) < CurrentTermsVersion;

module.exports = { CurrentTermsVersion, mustAcceptTerms };
