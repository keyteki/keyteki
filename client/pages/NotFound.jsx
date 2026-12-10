import React from 'react';
import { useTranslation } from 'react-i18next';
import ErrorMessage from '../Components/Site/ErrorMessage';

const NotFound = () => {
    const { t } = useTranslation();

    return (
        <ErrorMessage
            title={t('Page not found')}
            message={t("Sorry, the page you were looking for couldn't be found.")}
        />
    );
};

NotFound.displayName = 'NotFound';

export default NotFound;
