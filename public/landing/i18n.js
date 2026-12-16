(function () {
    'use strict';

    const storageKey = 'wrapgo_lang';
    const notice = document.getElementById('language-notice');
    const cache = {};
    let currentLanguage = document.documentElement.dataset.language || 'en';
    const languageSelect = document.querySelector('[data-language-select]');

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

    function updatePageElements() {
        document.documentElement.dataset.language = currentLanguage;
        document.documentElement.lang = currentLanguage;

        // Update text content for elements with data-i18n attribute
        document.querySelectorAll('[data-i18n]').forEach((el) => {
            const key = el.dataset.i18n;
            el.textContent = translate(key, el.textContent);
        });

        // Update aria-labels for elements with data-i18n-aria-label attribute
        document.querySelectorAll('[data-i18n-aria-label]').forEach((el) => {
            const key = el.dataset.i18nAriaLabel;
            el.setAttribute('aria-label', translate(key, el.getAttribute('aria-label')));
        });

        // Update placeholders for elements with data-i18n-placeholder attribute
        document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
            const key = el.dataset.i18nPlaceholder;
            el.setAttribute('placeholder', translate(key, el.getAttribute('placeholder')));
        });

        // Update meta tags
        const metaTags = {
            'meta[name="description"]': 'meta.description',
            'meta[property="og:title"]': 'meta.title',
            'meta[property="og:description"]': 'meta.ogDescription',
            'meta[property="og:image:alt"]': 'meta.ogImageAlt',
            'meta[property="og:locale"]': 'meta.locale'
        };

        Object.entries(metaTags).forEach(([selector, key]) => {
            const el = document.querySelector(selector);
            if (el) {
                const value = translate(key, el.getAttribute('content'));
                if (value) el.setAttribute('content', value);
            }
        });

        // Update page title
        const titleEl = document.querySelector('title');
        if (titleEl && cache[currentLanguage]) {
            const titleText = translate('meta.title', titleEl.textContent);
            if (titleText) titleEl.textContent = titleText;
        }
    }

    async function switchLanguage(language) {
        if (language === currentLanguage || !language) return;
        
        currentLanguage = language;
        
        try {
            await loadLanguage(language);
            updatePageElements();
            
            if (languageSelect) {
                languageSelect.value = language;
            }
            
            try {
                localStorage.setItem(storageKey, language);
            } catch (error) {
                console.warn('Could not save language preference:', error);
            }
        } catch (error) {
            console.error('Could not switch language:', error);
            notice.hidden = false;
        }
    }

    if (languageSelect) {
        languageSelect.value = currentLanguage;
        languageSelect.addEventListener('change', (e) => {
            switchLanguage(e.target.value);
        });
    }

    try {
        localStorage.setItem(storageKey, currentLanguage);
    } catch (error) {
        console.warn('Could not save language preference:', error);
    }

    window.landingI18n = { 
        t: translate,
        switchLanguage: switchLanguage
    };

    const requests = [loadLanguage('en')];
    if (currentLanguage !== 'en') requests.push(loadLanguage(currentLanguage));
    window.landingI18n.ready = Promise.all(requests).then(() => {
        updatePageElements();
    }).catch((error) => {
        console.error('Could not load landing translations:', error);
        notice.hidden = false;
    });
}());
