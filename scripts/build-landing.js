const fs = require('fs');
const path = require('path');

const landing = path.join(__dirname, '..', 'public', 'landing');
const pages = {
  en: { htmlLang: 'en', url: '/', file: 'index.html' },
  am: { htmlLang: 'hy', url: '/landing/am/index.html', file: 'am/index.html' },
  ru: { htmlLang: 'ru', url: '/landing/ru/index.html', file: 'ru/index.html' }
};

function escapeHtml(value) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function lookup(data, key) {
  return key.split('.').reduce((value, part) => value && value[part], data);
}

function render(template, language, translations, english, origin) {
  const page = pages[language];
  if (!page) throw new Error(`Unknown landing language: ${language}`);
  const missing = new Set();

  function text(key) {
    const translated = lookup(translations, key);
    const fallback = lookup(english, key);
    const value = typeof translated === 'string' && translated.trim() ? translated : fallback;
    if (typeof value !== 'string' || !value.trim()) throw new Error(`Missing English landing text: ${key}`);
    if (language !== 'en' && value === fallback && !(typeof translated === 'string' && translated.trim()) && !missing.has(key)) {
      console.warn(`Missing ${language} landing text: ${key}; using English.`);
      missing.add(key);
    }
    return escapeHtml(value);
  }

  let html = template.replace(
    /(<html\s+lang=")[^"]*("\s+data-language=")[^"]*(")/,
    `$1${page.htmlLang}$2${language}$3`
  );
  html = html.replace(/<([a-z][\w-]*)([^>]*\sdata-i18n="([^"]+)"[^>]*)>([^<]*)<\/\1>/gi,
    (match, tag, attributes, key) => `<${tag}${attributes}>${text(key)}</${tag}>`);
  html = html.replace(/<[a-z][\w-]*\b[^>]*\sdata-i18n-(?:placeholder|aria-label)="[^"]+"[^>]*>/gi,
    (tag) => {
      const bindings = [...tag.matchAll(/data-i18n-(placeholder|aria-label)="([^"]+)"/g)];
      bindings.forEach(([, attribute, key]) => {
        const pattern = new RegExp(`\\s${attribute}="[^"]*"`);
        if (!pattern.test(tag)) throw new Error(`Missing ${attribute} attribute for ${key}`);
        tag = tag.replace(pattern, () => ` ${attribute}="${text(key)}"`);
      });
      return tag;
    });

  const meta = [
    [/<title>[^<]*<\/title>/, `<title>${text('meta.title')}</title>`],
    [/<meta name="description" content="[^"]*">/, `<meta name="description" content="${text('meta.description')}">`],
    [/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${text('meta.title')}">`],
    [/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${text('meta.ogDescription')}">`],
    [/<meta property="og:locale" content="[^"]*">/, `<meta property="og:locale" content="${text('meta.locale')}">`],
    [/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${origin ? new URL('/logo512.png', origin).href : '/logo512.png'}">`],
    [/<meta property="og:image:alt" content="[^"]*">/, `<meta property="og:image:alt" content="${text('meta.ogImageAlt')}">`],
    [/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${origin ? new URL(page.url, origin).href : page.url}">`]
  ];
  meta.forEach(([pattern, replacement]) => {
    if (!pattern.test(html)) throw new Error(`Missing landing metadata: ${pattern}`);
    html = html.replace(pattern, () => replacement);
  });
  html = html.replace(/data-language-link="(en|am|ru)"(?: aria-current="page")?/g,
    (match, key) => `data-language-link="${key}"${key === language ? ' aria-current="page"' : ''}`);

  const alternates = origin ? [
    ['en', pages.en.url], ['hy', pages.am.url], ['ru', pages.ru.url], ['x-default', pages.en.url]
  ].map(([locale, url]) => `    <link rel="alternate" hreflang="${locale}" href="${new URL(url, origin).href}">`).join('\n') : '';
  const marker = /(    <!-- landing-alternates:start -->)[\s\S]*?(    <!-- landing-alternates:end -->)/;
  if (!marker.test(html)) throw new Error('Missing landing alternate-link markers');
  html = html.replace(marker, `$1\n${alternates ? alternates + '\n' : ''}$2`);
  return html;
}

function main() {
  let origin = process.env.LANDING_SITE_ORIGIN || process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (origin) {
    if (!origin.includes('://')) origin = `https://${origin}`;
    const parsed = new URL(origin);
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.pathname !== '/' || parsed.search || parsed.hash) {
      throw new Error('LANDING_SITE_ORIGIN must be an HTTP(S) origin without a path');
    }
    origin = parsed.origin;
  } else {
    console.warn('LANDING_SITE_ORIGIN is not set; absolute hreflang links will not be generated.');
  }
  const template = fs.readFileSync(path.join(landing, 'index.html'), 'utf8');
  const translations = Object.fromEntries(Object.keys(pages).map((language) => [
    language, JSON.parse(fs.readFileSync(path.join(landing, 'locales', `${language}.json`), 'utf8'))
  ]));
  for (const [language, page] of Object.entries(pages)) {
    const target = path.join(landing, page.file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, render(template, language, translations[language], translations.en, origin));
    console.log(`Generated ${page.file}`);
  }
}

if (require.main === module) main();
module.exports = { render };
