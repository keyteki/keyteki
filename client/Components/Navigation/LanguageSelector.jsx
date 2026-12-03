import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import NavDropdown from './NavDropdown';

const languages = [
    {
        name: 'English',
        value: 'en'
    },
    {
        name: 'Espanol',
        value: 'es'
    },
    {
        name: 'Deutsch',
        value: 'de'
    },
    {
        name: 'Portugues',
        value: 'pt'
    },
    {
        name: 'Italiano',
        value: 'it'
    },
    {
        name: 'Francais',
        value: 'fr'
    },
    {
        name: 'Polski',
        value: 'pl'
    },
    {
        name: 'Thai',
        value: 'th'
    },
    {
        name: 'Chinese (Simplified)',
        value: 'zhhans'
    },
    {
        name: 'Chinese (Traditional)',
        value: 'zhhant'
    },
    {
        name: 'Korean',
        value: 'ko'
    },
    {
        name: 'Tieng Viet',
        value: 'vi'
    }
];

const LanguageSelector = () => {
    const { i18n } = useTranslation();

    useEffect(() => {
        if (!languages.some((language) => language.value === i18n.language)) {
            i18n.changeLanguage('en');
        }
    }, [i18n]);

    return (
        <NavDropdown
            title={String(i18n.language || 'en').toUpperCase()}
            triggerLabel='Language'
            items={languages.map((language) => ({
                key: language.value,
                label: language.name,
                isCurrent: language.value === i18n.language
            }))}
            onAction={(key) => i18n.changeLanguage(key)}
        />
    );
};

export default LanguageSelector;
