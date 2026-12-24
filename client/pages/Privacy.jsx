import React from 'react';
import Page from '../Components/Site/Page';
import Frame from '../Components/Site/Frame';

import { Trans, useTranslation } from 'react-i18next';

const Privacy = () => {
    const { t } = useTranslation();

    return (
        <Page>
            <Frame title={t('Privacy Policy')}>
                <div className='prose-site'>
                    <h3>
                        <Trans>Background</Trans>
                    </h3>

                    <p>
                        <Trans i18nKey='privacy.background'>
                            Even though this is only a site to play a card game online, we still
                            take your privacy and the security of your data seriously. This policy
                            outlines what data we store about you, why we store it and what we do
                            with it.
                        </Trans>
                    </p>

                    <h3>
                        <Trans>What data we store</Trans>
                    </h3>
                    <Trans i18nKey='privacy.whatwestore'>
                        <p>
                            When you sign up for the site (which is required to play or spectate on
                            games), we collect a username, your email address, a password and the IP
                            address of the computer you&quot;re using when you sign up.
                        </p>
                        <p>
                            When you play games on the site, we collect information about the games
                            you play(the deck you are using to play with, who you are playing
                            against and the outcome of the game).
                        </p>
                        <p>If you chat in the lobby, your messages are stored.</p>
                    </Trans>

                    <h3>
                        <Trans>Why we collect it</Trans>
                    </h3>
                    <p>
                        <Trans i18nKey='privacy.why'>
                            We collect a username to identify you on the site and so that people
                            know who they are playing against.
                        </Trans>
                    </p>
                    <p>
                        <Trans i18nKey='privacy.whyemail'>Your email address is used</Trans>:
                    </p>
                    <ul>
                        <li>
                            <Trans i18nKey='privacy.whyemail.1'>
                                in order to verify that you are a real person and not an automated
                                program(or &quot;bot&quot;).
                            </Trans>
                        </li>
                        <li>
                            <Trans i18nKey='privacy.whyemail.2'>
                                to enchance the security and general environment of the site by
                                allowing us to restrict people to one account per email address, or
                                to prevent a user using the site.
                            </Trans>
                        </li>
                        <li>
                            <Trans i18nKey='privacy.whyemail.4'>
                                to allow you to reset your password if you forget it
                            </Trans>
                        </li>
                        <li>
                            <Trans i18nKey='privacy.whyemail.5'>
                                to send you critical updates about the site from time to time (We
                                have to date never sent one of these)
                            </Trans>
                        </li>
                    </ul>
                    <p>
                        <Trans i18nKey='privacy.ipaddress'>
                            The IP address of the computer you use is collected in order to protect
                            the security and integrity of the site and allow us to prevent abuse of
                            the site.
                        </Trans>
                    </p>
                    <p>
                        <Trans i18nKey='privacy.lobby'>
                            Your lobby messages are stored so that we can display them to other
                            users of the site and to detect patterns of abusive behaviour. Your
                            messages may also be moderated to remove offensive content, or deleted
                            altogether at our discretion.
                        </Trans>
                    </p>
                    <p>
                        <Trans i18nKey='privacy.reports'>
                            When you report a message or a player, we store your report, the
                            reported message or username and the chat before it, so that a moderator
                            can look at it. Reports are deleted six months after a moderator
                            dismisses them, or a year after they act on them.
                        </Trans>
                    </p>
                    <p>
                        <Trans i18nKey='privacy.warnings'>
                            If a moderator warns you, we keep the warning, which part of the terms
                            it was for and any message with it for a year, so that moderators can
                            see it if you are reported again.
                        </Trans>
                    </p>
                </div>
            </Frame>
        </Page>
    );
};

Privacy.displayName = 'Privacy';

export default Privacy;
