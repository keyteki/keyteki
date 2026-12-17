import React from 'react';
import { Trans, useTranslation } from 'react-i18next';

import Page from '../Components/Site/Page';
import Frame from '../Components/Site/Frame';

export const AppealsEmail = 'admin@thecrucible.online';

const Terms = () => {
    const { t } = useTranslation();

    return (
        <Page>
            <Frame title={t('Terms of Use')}>
                <div className='prose-site'>
                    <p>
                        <Trans i18nKey='terms.intro'>
                            The Crucible Online is a free site, run by volunteers, for playing
                            KeyForge online. By making an account you agree to these terms.
                        </Trans>
                    </p>

                    <h3>
                        <Trans>What isn&apos;t allowed</Trans>
                    </h3>
                    <p>
                        <Trans i18nKey='terms.notallowed'>
                            In chat, and in usernames, game names and deck names, don&apos;t post:
                        </Trans>
                    </p>
                    <ul>
                        <li>
                            <Trans i18nKey='terms.notallowed.harassment'>
                                harassment, bullying or threats
                            </Trans>
                        </li>
                        <li>
                            <Trans i18nKey='terms.notallowed.hate'>
                                hate speech, or abuse of anyone for who they are
                            </Trans>
                        </li>
                        <li>
                            <Trans i18nKey='terms.notallowed.sexual'>sexual content</Trans>
                        </li>
                        <li>
                            <Trans i18nKey='terms.notallowed.selfharm'>
                                anything that encourages suicide, self-harm or eating disorders
                            </Trans>
                        </li>
                        <li>
                            <Trans i18nKey='terms.notallowed.spam'>
                                spam, scams or links to harmful sites
                            </Trans>
                        </li>
                        <li>
                            <Trans i18nKey='terms.notallowed.illegal'>
                                anything else that is illegal
                            </Trans>
                        </li>
                    </ul>
                    <p>
                        <Trans i18nKey='terms.accounts'>
                            Don&apos;t pretend to be someone else, and don&apos;t make another
                            account to get around a ban.
                        </Trans>
                    </p>

                    <h3>
                        <Trans>Reporting and blocking</Trans>
                    </h3>
                    <p>
                        <Trans i18nKey='terms.reporting'>
                            Use the flag beside a chat message or a player&apos;s name to report
                            them to the moderators. Moderators see what you reported, the chat
                            before it and who sent the report. They never tell a player who reported
                            them.
                        </Trans>
                    </p>
                    <p>
                        <Trans i18nKey='terms.blocking'>
                            You can also block a player, from the report or from your block list.
                            You won&apos;t see their chat or their games, and they can&apos;t join
                            or watch yours.
                        </Trans>
                    </p>

                    <h3>
                        <Trans>What moderators do</Trans>
                    </h3>
                    <p>
                        <Trans i18nKey='terms.moderation'>
                            Moderators look at every report. They can remove messages, stop a player
                            chatting, or close their account. Reports are kept for six months once
                            dismissed, and for a year once acted on.
                        </Trans>
                    </p>

                    <h3>
                        <Trans>Appeals</Trans>
                    </h3>
                    <p>
                        {t('terms.appeals')} <a href={`mailto:${AppealsEmail}`}>{AppealsEmail}</a>
                    </p>
                </div>
            </Frame>
        </Page>
    );
};

Terms.displayName = 'Terms';

export default Terms;
