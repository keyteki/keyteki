const StorageKey = 'keyteki-theme';
const listeners = new Set();
let systemQuery;

const readPreference = () => {
    const stored = window.localStorage.getItem(StorageKey);

    return stored === 'light' || stored === 'dark' ? stored : 'system';
};

const systemTheme = () => (systemQuery?.matches === false ? 'light' : 'dark');

const resolve = (preference) => (preference === 'system' ? systemTheme() : preference);

const apply = () => {
    const theme = resolve(readPreference());
    const html = document.documentElement;
    html.classList.remove('light', 'dark');
    html.classList.add(theme);
    html.setAttribute('data-theme', theme);
    listeners.forEach((listener) => listener());
};

export const getThemePreference = readPreference;

export const getTheme = () => resolve(readPreference());

export const setThemePreference = (preference) => {
    if (preference === 'light' || preference === 'dark') {
        window.localStorage.setItem(StorageKey, preference);
    } else {
        window.localStorage.removeItem(StorageKey);
    }

    apply();
};

export const subscribeToTheme = (listener) => {
    listeners.add(listener);

    return () => listeners.delete(listener);
};

export const initializeTheme = () => {
    if (typeof window.matchMedia === 'function' && !systemQuery) {
        systemQuery = window.matchMedia('(prefers-color-scheme: dark)');
        systemQuery.addEventListener('change', () => {
            if (readPreference() === 'system') {
                apply();
            }
        });
    }

    apply();
};
