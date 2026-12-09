import React from 'react';
import { useTranslation } from 'react-i18next';
import ErrorMessage from '../Components/Site/ErrorMessage';

const Unauthorised = () => {
    const { t } = useTranslation();

    return (
        <ErrorMessage
            title={t('Not authorised')}
            message={t('Sorry, you are not authorised to view that page.')}
        />
    );
};

Unauthorised.displayName = 'Unauthorised';

export default Unauthorised;
