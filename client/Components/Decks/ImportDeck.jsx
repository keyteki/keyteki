import React, { useEffect } from 'react';
import { Formik } from 'formik';
import * as yup from 'yup';
import { Trans, useTranslation } from 'react-i18next';

import ApiStatus from '../Site/ApiStatus';
import Field from '../Site/Field';
import PendingButton from '../Site/PendingButton';
import { useSaveDeckMutation } from '../../redux/api';

const ImportDeck = ({ onClose }) => {
    const { t } = useTranslation();
    const [saveDeck, saveDeckState] = useSaveDeckMutation();

    useEffect(() => {
        if (saveDeckState.isSuccess) {
            onClose?.();
            saveDeckState.reset();
        }
    }, [onClose, saveDeckState]);

    const apiState = saveDeckState.isUninitialized
        ? null
        : {
              loading: saveDeckState.isLoading,
              success: saveDeckState.isSuccess,
              message: saveDeckState.isSuccess
                  ? t('Deck added successfully')
                  : saveDeckState.error?.data?.message
          };

    const schema = yup.object({
        deckLink: yup
            .string()
            .required(t('You must specify the deck link'))
            .notOneOf(
                ['https://www.keyforgegame.com/deck-details/00000000-0000-0000-0000-000000000000'],
                t('The URL you entered is invalid.  Please check it and try again.')
            )
            .matches(
                /[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/,
                t('The URL you entered is invalid.  Please check it and try again.')
            )
    });

    const initialValues = {
        deckLink: ''
    };

    const onSubmit = (values) => {
        const regex = /[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/;
        const uuid = values.deckLink.match(regex);

        saveDeck({ uuid: uuid[0] });
    };

    return (
        <div className='flex flex-col gap-4'>
            <ApiStatus state={apiState} onClose={() => saveDeckState.reset()} />
            <div className='prose-site flex flex-col gap-2 text-sm text-ink-dim'>
                <Trans i18nKey='importdeck.enterlink'>
                    <p>
                        Enter the deck link from the&nbsp;
                        <a
                            href='https://keyforgegame.com'
                            target='_blank'
                            rel='noopener noreferrer'
                        >
                            keyforge website.
                        </a>
                    </p>
                    <p>
                        Either search for a deck, or find one from the &quot;My Decks&quot; section
                        of the website. Find the URL of the deck and paste it into the box below.
                    </p>
                    <p>The URL looks like this:</p>
                </Trans>
                <div className='overflow-x-auto border border-gold-hair bg-well px-3 py-2 font-mono text-xs text-ink'>
                    https://www.keyforgegame.com/deck-details/00000000-0000-0000-0000-000000000000
                </div>
            </div>
            <Formik validationSchema={schema} onSubmit={onSubmit} initialValues={initialValues}>
                {(formProps) => (
                    <form
                        className='flex flex-col gap-4'
                        onSubmit={(event) => {
                            event.preventDefault();
                            formProps.handleSubmit(event);
                        }}
                    >
                        <Field
                            label={t('Deck Link')}
                            placeholder={t('Enter the deck link')}
                            type='text'
                            {...formProps.getFieldProps('deckLink')}
                            isInvalid={!!(formProps.touched.deckLink && formProps.errors.deckLink)}
                            errorMessage={
                                formProps.touched.deckLink ? formProps.errors.deckLink : undefined
                            }
                        />
                        <div className='flex justify-end'>
                            <PendingButton
                                type='submit'
                                variant='primary'
                                isPending={saveDeckState.isLoading}
                            >
                                {t('Import')}
                            </PendingButton>
                        </div>
                    </form>
                )}
            </Formik>
        </div>
    );
};

ImportDeck.displayName = 'ImportDeck';

export default ImportDeck;
