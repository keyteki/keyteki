import fs from 'fs';
import path from 'path';

const checkedDirs = ['client/Components/Site', 'client/Components/Profile'];
const notYetRedesigned = [
    'Avatar.jsx',
    'CardHoverPreview.jsx',
    'ErrorBoundary.jsx',
    'Modal.jsx',
    'Panel.jsx'
];
const offPalette = [
    /\b(bg|text|border|ring|from|via|to|shadow|outline|fill|stroke)-(amber|yellow|orange|zinc|gray|slate|stone|neutral|sky|blue|indigo|red|rose|emerald|green|lime|teal|cyan|purple|violet)-[0-9]{2,3}\b/,
    /\b(bg|text|border|ring)-default-[0-9]{2,3}\b/,
    /\btext-white\b/,
    /\b(bg|border|text|ring)-(white|black)\/[0-9[]/,
    /#[0-9a-fA-F]{3,8}\b/,
    /(?<![:-])\buppercase\b/
];

const sourceFiles = (dir) =>
    fs
        .readdirSync(dir, { withFileTypes: true })
        .flatMap((entry) =>
            entry.isDirectory()
                ? sourceFiles(path.join(dir, entry.name))
                : /\.jsx?$/.test(entry.name) && !notYetRedesigned.includes(entry.name)
                  ? [path.join(dir, entry.name)]
                  : []
        );

describe('the site palette', () => {
    it('uses the site tokens rather than raw colours or off-palette classes', () => {
        const found = [];
        for (const file of checkedDirs.flatMap(sourceFiles)) {
            const lines = fs.readFileSync(file, 'utf8').split('\n');
            lines.forEach((line, index) => {
                for (const pattern of offPalette) {
                    const match = line.match(pattern);
                    if (match) {
                        found.push(`${file}:${index + 1} ${match[0]}`);
                    }
                }
            });
        }

        expect(found).toEqual([]);
    });
});
