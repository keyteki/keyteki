/* global document, window, getComputedStyle */
// Screenshots of the dev board's fixtures (/dev/board) at each screen size and theme, with a report of anything
// that scrolls and any page errors. Needs the dev server running.
//
//   npm run board:shots
//   npm run board:shots -- --fixture=crowded --size=phone --theme=light
//
// Images go to testoutput/board-shots/<size>-<theme>-<fixture>.png. Set BOARD_URL for another server.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const fixtures = Object.keys(require('../../client/dev/boardFixtures.json'));

const sizes = {
    phone: { width: 390, height: 844, isMobile: true, hasTouch: true },
    'phone-landscape': { width: 844, height: 390, isMobile: true, hasTouch: true },
    tablet: { width: 1180, height: 820, isMobile: true, hasTouch: true },
    desktop: { width: 1440, height: 900, isMobile: false, hasTouch: false }
};
const themes = ['dark', 'light'];

const option = (name) =>
    process.argv
        .find((arg) => arg.startsWith(`--${name}=`))
        ?.split('=')[1]
        ?.split(',');

const pick = (all, name) => {
    const wanted = option(name);
    const unknown = wanted?.filter((value) => !all.includes(value)) || [];
    if (unknown.length > 0) {
        throw new Error(`Unknown ${name}: ${unknown.join(', ')}. Known: ${all.join(', ')}`);
    }
    return wanted || all;
};

const base = process.env.BOARD_URL || 'http://localhost:4000';
const outDir = path.resolve('testoutput/board-shots');

const findOverflow = () => {
    const results = [];
    const page = document.scrollingElement;
    if (page.scrollHeight > window.innerHeight + 1 || page.scrollWidth > window.innerWidth + 1) {
        results.push(`page ${page.scrollWidth}x${page.scrollHeight}`);
    }
    for (const element of document.querySelectorAll('body *')) {
        const style = getComputedStyle(element);
        const scrolls = (value) => ['auto', 'scroll'].includes(value);
        const x = scrolls(style.overflowX) && element.scrollWidth > element.clientWidth + 1;
        const y = scrolls(style.overflowY) && element.scrollHeight > element.clientHeight + 1;
        if ((x || y) && element.clientHeight > 0) {
            const name = [...element.classList].slice(0, 2).join('.');
            results.push(
                `${element.tagName.toLowerCase()}${name ? '.' + name : ''} ${x ? 'x' : ''}${
                    y ? 'y' : ''
                }`
            );
        }
    }
    return results;
};

const run = async () => {
    const chosenSizes = pick(Object.keys(sizes), 'size');
    const chosenThemes = pick(themes, 'theme');
    const chosenFixtures = pick(fixtures, 'fixture');
    fs.mkdirSync(outDir, { recursive: true });

    const browser = await chromium.launch();
    let failed = false;
    try {
        for (const sizeName of chosenSizes) {
            for (const theme of chosenThemes) {
                const { width, height, ...device } = sizes[sizeName];
                const context = await browser.newContext({
                    viewport: { width, height },
                    deviceScaleFactor: 1,
                    ...device
                });
                await context.addInitScript((value) => {
                    localStorage.setItem('keyteki-theme', value);
                }, theme);
                const page = await context.newPage();
                const errors = [];
                page.on('pageerror', (error) => errors.push(error.message));
                page.on('console', (message) => {
                    if (message.type() === 'error') {
                        errors.push(message.text());
                    }
                });

                for (const fixture of chosenFixtures) {
                    errors.length = 0;
                    await page.goto(`${base}/dev/board?fixture=${fixture}&panel=0`, {
                        waitUntil: 'networkidle'
                    });
                    await page.waitForSelector('.game-board', { timeout: 15000 });
                    const name = `${sizeName}-${theme}-${fixture}`;
                    await page.screenshot({ path: path.join(outDir, `${name}.png`) });
                    const overflow = await page.evaluate(findOverflow);
                    const notes = [
                        overflow.length > 0 && `scrolls: ${overflow.join(', ')}`,
                        errors.length > 0 && `errors: ${errors.join(' | ')}`
                    ].filter(Boolean);
                    failed = failed || errors.length > 0;
                    console.log(`${name}${notes.length ? '\n    ' + notes.join('\n    ') : ''}`);
                }
                await context.close();
            }
        }
    } finally {
        await browser.close();
    }

    console.log(`Saved to ${path.relative(process.cwd(), outDir)}`);
    process.exitCode = failed ? 1 : 0;
};

run().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
