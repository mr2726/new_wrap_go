import en from "./data.json";
import ru from "./data_ru.json";
import am from "./data_am.json";

const locales = [en, ru, am];

const optionsFor = (locale, field) => {
    if (field === "country") return locale.companyInfo.fields.country.options;
    if (field === "industry") return locale.companyInfo.fields.industry.options;
    return null;
};

export const companyOptionValue = (field, index) => optionsFor(en, field)?.[index];

export const normalizeCompanyOption = (field, value) => {
    const canonical = optionsFor(en, field);
    if (!canonical || !value) return value;

    for (const locale of locales) {
        const index = optionsFor(locale, field).indexOf(value);
        if (index !== -1) return canonical[index];
    }

    return value;
};
