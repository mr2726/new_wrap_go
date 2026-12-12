(function () {
    'use strict';

    const storageKey = 'wrapgo_lang';
    const notice = document.getElementById('language-notice');
    const cache = {};
    const currentLanguage = document.documentElement.dataset.language;
    const languageSelect = document.querySelector('[data-language-select]');
    const languagePaths = {
        en: '/',
        am: '/landing/am/index.html',
        ru: '/landing/ru/index.html'
    };

    if (languageSelect) {
        languageSelect.value = currentLanguage;
        languageSelect.addEventListener('change', () => {
            const destination = languagePaths[languageSelect.value];
            if (destination) window.location.assign(destination);
        });
    }

    function valueAt(data, key) {
        return key.split('.').reduce((value, part) => value && value[part], data);
    }

    function translate(key, fallback) {
        const value = valueAt(cache[currentLanguage], key);
        const english = valueAt(cache.en, key);
        if (typeof value === 'string' && value.trim()) return value;
        if (typeof english === 'string' && english.trim()) return english;
        return fallback || '';
    }

    async function loadLanguage(language) {
        if (cache[language]) return cache[language];
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        try {
            const response = await fetch('/landing/locales/' + language + '.json', { signal: controller.signal });
            if (!response.ok) throw new Error('Translation request failed: ' + response.status);
            const data = await response.json();
            if (!data || typeof data !== 'object' || Array.isArray(data)) {
                throw new Error('Invalid translation data for ' + language);
            }
            cache[language] = data;
            return data;
        } finally {
            clearTimeout(timeout);
        }
    }

    try {
        localStorage.setItem(storageKey, currentLanguage);
    } catch (error) {
        console.warn('Could not save language preference:', error);
    }

    window.landingI18n = { t: translate };
    const requests = [loadLanguage('en')];
    if (currentLanguage !== 'en') requests.push(loadLanguage(currentLanguage));
    window.landingI18n.ready = Promise.all(requests).catch((error) => {
        console.error('Could not load landing translations:', error);
        notice.hidden = false;
    });
}());
