const fs = require('fs');
const path = require('path');
const { render } = require('../scripts/build-landing');

const landing = path.join(__dirname, '..', 'public', 'landing');
const template = fs.readFileSync(path.join(landing, 'index.html'), 'utf8');
const locales = Object.fromEntries(['en', 'am', 'ru'].map((lang) => [
  lang, JSON.parse(fs.readFileSync(path.join(landing, 'locales', `${lang}.json`), 'utf8'))
]));
const lookup = (data, key) => key.split('.').reduce((value, part) => value && value[part], data);

test.each([
  ['en', 'en', '/'],
  ['am', 'hy', '/landing/am/index.html'],
  ['ru', 'ru', '/landing/ru/index.html']
])('renders a complete static %s landing with localized metadata', (language, htmlLang, canonical) => {
  const html = render(template, language, locales[language], locales.en, 'https://example.test');
  const doc = new DOMParser().parseFromString(html, 'text/html');
  expect(doc.documentElement.lang).toBe(htmlLang);
  expect(doc.querySelectorAll('h1')).toHaveLength(1);
  expect(doc.title).toBe(locales[language].meta.title);
  expect(doc.querySelector('meta[name="description"]').content).toBe(locales[language].meta.description);
  expect(doc.querySelector('meta[property="og:locale"]').content).toBe(locales[language].meta.locale);
  expect(doc.querySelector('meta[property="og:image"]').content).toBe('https://example.test/logo512.png');
  expect(doc.querySelector('meta[property="og:image:alt"]').content).toBe(locales[language].meta.ogImageAlt);
  expect(doc.querySelector('link[rel="icon"][sizes="96x96"]').getAttribute('href')).toBe('/favicon-96.png');
  expect(doc.querySelector('link[rel="apple-touch-icon"]').getAttribute('href')).toBe('/apple-touch-icon.png');
  expect(doc.querySelector('link[rel="manifest"]').getAttribute('href')).toBe('/manifest.json');
  expect(doc.querySelector('link[rel="canonical"]').href).toBe(`https://example.test${canonical}`);
  expect([...doc.querySelectorAll('link[rel="alternate"]')].map((link) => link.hreflang))
    .toEqual(['en', 'hy', 'ru', 'x-default']);
  expect(doc.querySelector(`[data-language-link="${language}"]`).getAttribute('aria-current')).toBe('page');
  doc.querySelectorAll('[data-i18n]').forEach((element) => {
    expect(element.textContent).toBe(lookup(locales[language], element.dataset.i18n));
  });
  doc.querySelectorAll('[data-i18n-placeholder], [data-i18n-aria-label]').forEach((element) => {
    ['placeholder', 'aria-label'].forEach((attribute) => {
      const key = element.getAttribute(`data-i18n-${attribute}`);
      if (key) expect(element.getAttribute(attribute)).toBe(lookup(locales[language], key));
    });
  });
  expect([...doc.querySelectorAll('select[name="interest"] option')].map((option) => option.value))
    .toEqual(['', 'advertising', 'driver', 'fleet', 'other']);
});

test('uses English for an empty translation and escapes translated text', () => {
  const incomplete = {
    ...locales.am,
    hero: { ...locales.am.hero, titlePrefix: '', titleHighlight: '<test & value>' },
    nav: { ...locales.am.nav, language: 'Language $&' },
    meta: { ...locales.am.meta, title: 'Title $&' }
  };
  const warning = jest.spyOn(console, 'warn').mockImplementation(() => {});
  const doc = new DOMParser().parseFromString(render(template, 'am', incomplete, locales.en), 'text/html');
  expect(warning).toHaveBeenCalledWith('Missing am landing text: hero.titlePrefix; using English.');
  warning.mockRestore();
  expect(doc.querySelector('[data-i18n="hero.titlePrefix"]').textContent).toBe(locales.en.hero.titlePrefix);
  expect(doc.querySelector('[data-i18n="hero.titleHighlight"]').textContent).toBe('<test & value>');
  expect(doc.querySelector('[data-i18n="hero.titleHighlight"]').children).toHaveLength(0);
  expect(doc.title).toBe('Title $&');
  expect(doc.querySelector('.language-selector').getAttribute('aria-label')).toBe('Language $&');
  expect(doc.querySelector('link[rel="canonical"]').getAttribute('href')).toBe('/landing/am/index.html');
  expect(doc.querySelectorAll('link[rel="alternate"]')).toHaveLength(0);
});

test('public icon assets match their manifest and HTML sizes', () => {
  const publicDir = path.join(__dirname, '..', 'public');
  const manifest = JSON.parse(fs.readFileSync(path.join(publicDir, 'manifest.json'), 'utf8'));
  const doc = new DOMParser().parseFromString(fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8'), 'text/html');
  expect(manifest.name).toBe('WrapGo');
  const icons = [
    ['favicon-32.png', 32], ['favicon-48.png', 48], ['favicon-96.png', 96],
    ['apple-touch-icon.png', 180], ['logo192.png', 192], ['logo512.png', 512]
  ];
  icons.forEach(([file, size]) => {
    const png = fs.readFileSync(path.join(publicDir, file));
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([size, size]);
  });
  const ico = fs.readFileSync(path.join(publicDir, 'favicon.ico'));
  const dimensions = Array.from({ length: ico.readUInt16LE(4) }, (_, index) => ico.readUInt8(6 + index * 16));
  expect(dimensions).toEqual(expect.arrayContaining([16, 32, 48, 64]));
  expect(doc.querySelector('link[rel="apple-touch-icon"]').getAttribute('href')).toBe('%PUBLIC_URL%/apple-touch-icon.png');
  expect(manifest.icons.filter((icon) => icon.type === 'image/png').map((icon) => icon.src))
    .toEqual(['logo192.png', 'logo512.png']);
});
