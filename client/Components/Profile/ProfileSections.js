export const ProfileSections = [
    {
        key: 'account',
        label: 'Account',
        description: 'Your name, email address, password and avatar.',
        fields: [
            'username',
            'email',
            'emailUpdates',
            'currentPassword',
            'password',
            'passwordAgain',
            'avatar'
        ]
    },
    {
        key: 'integrations',
        label: 'Integrations',
        description: 'Your Patreon account and Challonge API key.',
        fields: ['challongeApiKey', 'challongeApiSubdomain']
    },
    {
        key: 'gameplay',
        label: 'Gameplay',
        description: 'When the game stops to ask you before it acts.',
        fields: ['orderForcedAbilities', 'confirmOneClick']
    },
    {
        key: 'appearance',
        label: 'Appearance',
        description: 'The theme, your cards and the game board.',
        fields: ['cardSize', 'hud', 'useHalfSizedCards', 'showAccolades', 'background']
    }
];

export const getProfileSection = (key) =>
    ProfileSections.find((section) => section.key === key) || ProfileSections[0];

export const sectionsWithFields = (fieldNames) =>
    ProfileSections.filter((section) =>
        section.fields.some((field) => fieldNames.includes(field))
    ).map((section) => section.key);
