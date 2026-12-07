import React from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { buttonVariants } from '@heroui/react';

import Page from '../Components/Site/Page';
import Frame from '../Components/Site/Frame';
import Link from '../Components/Navigation/Link';

const About = () => {
    const { t } = useTranslation();

    return (
        <Page>
            <Frame
                title={t('About The Crucible Online - Help and information')}
                actions={
                    <a
                        className={buttonVariants({ variant: 'tertiary' })}
                        target='_blank'
                        rel='noreferrer'
                        href='https://github.com/keyteki/keyteki/issues'
                    >
                        {t('Report Problems')}
                    </a>
                }
            >
                <div className='prose-site'>
                    <Trans i18nKey='about.whatisthis'>
                        <h3>What is this?</h3>

                        <p>
                            This site was setup to allow you to play Keyforge, a Unique Deck Game
                            from Ghost Galaxy in your browser.
                        </p>
                    </Trans>
                    <Trans i18nKey='about.cool'>
                        <h3>That&apos;s pretty cool! But how does any of this work?</h3>
                        <p>
                            Head on over to the <Link href='/how-to-play'>How To Play guide</Link>{' '}
                            for a thorough explanation.
                        </p>
                    </Trans>
                    <Trans i18nKey='about.whydiscarded'>
                        <h3>
                            Why do my best cards always get discarded? / Why do I/my opponent draw 6
                            brobnar cards every turn?
                        </h3>
                        <p>
                            This is question that gets asked a lot (usually less politely!). The
                            shuffle code is fine. It uses a Fisher-Yates algorithm which is the best
                            card shuffling algorithm available. Real randomness can be quite jarring
                            when you&apos;re used to imperfect human shuffling. But why believe me?
                            Believe the numbers:
                        </p>
                        <p>
                            The discard random card code has been run through a test routine 1
                            million times, here are the results for a hand size of 6:
                        </p>
                        <pre>
                            1: 166,840
                            <br />
                            2: 166,344
                            <br />
                            3: 166,767
                            <br />
                            4: 166,594
                            <br />
                            5: 166,546
                            <br />
                            6: 166,908
                            <br />
                        </pre>
                        <p>
                            That said, if you can prove there is a bug, please do raise an issue on
                            GitHub!
                        </p>
                    </Trans>
                    <Trans i18nKey='about.thanks'>
                        <h3>Special Thanks</h3>
                        <p>
                            I&apos;d like to thank Jadiel for starting this site and taking good
                            care of it before I got involved!
                        </p>
                    </Trans>
                    <Trans i18nKey='about.colors'>
                        <h3>Meaning of Username Colors</h3>
                        <p>
                            Some usernames have different colors and the intent is to acknowledge
                            the supporters of the platform:
                        </p>
                        <ul className='list-disc pl-6'>
                            <li>
                                <span className='username role-admin'>admin</span> - site
                                administrator
                            </li>
                            <li>
                                <span className='username role-contributor'>contributor</span> -
                                people who have made significant development contributions to the
                                site
                            </li>
                            <li>
                                <span className='username role-supporter'>supporter</span> - patreon
                                supporters
                            </li>
                            <li>
                                <span className='username role-winner'>winner</span> - current
                                tournament winner
                            </li>
                            <li>
                                <span className='username role-previouswinner'>
                                    previous winner
                                </span>{' '}
                                - former tournament winner
                            </li>
                        </ul>
                    </Trans>
                    <Trans i18nKey='about.addicons'>
                        <h3>Additional Icons</h3>
                        <p>
                            Some icons were included from game-icons.net: Death Note by
                            <a
                                target='_blank'
                                href='http://lorcblog.blogspot.com/'
                                rel='noopener noreferrer'
                            >
                                lorc
                            </a>
                            <a
                                target='_blank'
                                href='https://creativecommons.org/licenses/by/3.0/'
                                rel='noopener noreferrer'
                            >
                                CC-BY 3.0
                            </a>
                        </p>
                        <p>
                            Time Limit icon made by
                            <a
                                href='https://www.flaticon.com/authors/minh-hoang'
                                title='Minh Hoang'
                            >
                                Minh Hoang
                            </a>
                            from
                            <a href='https://www.flaticon.com/' title='Flaticon'>
                                www.flaticon.com
                            </a>
                            is licensed by
                            <a
                                href='http://creativecommons.org/licenses/by/3.0/'
                                title='Creative Commons BY 3.0'
                                target='_blank'
                                rel='noopener noreferrer'
                            >
                                CC 3.0 BY
                            </a>
                        </p>
                    </Trans>
                    <Trans i18nKey='about.addnotes'>
                        <h3>Additional Notes</h3>
                        <p>
                            The Keyforge Unique Deck Game, the artwork and many other things are all
                            copyright Fantasy Flight Games and I make no claims of ownership or
                            otherwise of any of the artwork or trademarks. This site exists for
                            passionate fans to play a game they enjoy and augment, rather than
                            replace, the in person LCG. Ghost Galaxy does not endorse, support, and
                            is not involved with, this site in any way.
                        </p>
                    </Trans>
                </div>
            </Frame>
        </Page>
    );
};

About.displayName = 'About';

export default About;
