import fs from 'fs';
import path from 'path';

const boardDir = 'client/Components/GameBoard';
const offPalette = [
    /\b(bg|text|border|ring|from|via|to|shadow|outline|fill|stroke)-(amber|yellow|orange|zinc|gray|slate|stone|neutral|sky|blue|indigo|red|rose|emerald|green|lime|teal|cyan|purple|violet)-[0-9]{2,3}\b/,
    /\b(bg|text|border|ring)-default-[0-9]{2,3}\b/,
    /\bbg-black\/[6-9][0-9]\b/,
    /(?<![:-])\buppercase\b/
];

const sourceFiles = (dir) =>
    fs
        .readdirSync(dir, { withFileTypes: true })
        .flatMap((entry) =>
            entry.isDirectory()
                ? sourceFiles(path.join(dir, entry.name))
                : /\.jsx?$/.test(entry.name)
                  ? [path.join(dir, entry.name)]
                  : []
        );

const panels = ['ConnectionLost.jsx', 'MovablePanel.jsx', 'WaitingChip.jsx'];
const themeless = [/\btext-white\b/, /\b(bg|border|text|ring)-(white|black)\/[0-9[]/];

const offending = (files, patterns) => {
    const found = [];
    for (const file of files) {
        const lines = fs.readFileSync(file, 'utf8').split('\n');
        lines.forEach((line, index) => {
            for (const pattern of patterns) {
                const match = line.match(pattern);
                if (match) {
                    found.push(`${file}:${index + 1} ${match[0]}`);
                }
            }
        });
    }
    return found;
};

describe('the game board palette', () => {
    it('draws the panels with theme tints', () => {
        expect(
            offending(
                panels.map((name) => path.join(boardDir, name)),
                themeless
            )
        ).toEqual([]);
    });

    it('uses the site tokens rather than off-palette classes', () => {
        expect(offending(sourceFiles(boardDir), offPalette)).toEqual([]);
    });
});
