import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import en from "./data/data.json";
import ru from "./data/data_ru.json";
import am from "./data/data_am.json";
import { companyOptionValue, normalizeCompanyOption } from "./data/companyOptions";
import { getSession, signIn, signUp } from "./data/service";
import Singin from "./Pages/Singin";
import Signup from "./Pages/Singup";
import CompanyInfo from "./Pages/CompanyInfoForm";
import SettingsForm from "./Components/SettingsForm";

jest.mock("./data/service", () => ({
    getSession: jest.fn(),
    signIn: jest.fn(),
    signUp: jest.fn(),
}));

jest.mock("./data/accountRouting", () => ({
    resolveAuthPage: jest.fn(),
    getAccountDestination: jest.fn(),
}));

const locales = { en, ru, am };

beforeEach(() => {
    jest.clearAllMocks();
    getSession.mockResolvedValue({ data: { session: null } });
});

function expectMatchingSchema(reference, translated) {
    if (Array.isArray(reference)) {
        expect(Array.isArray(translated)).toBe(true);
        expect(translated).toHaveLength(reference.length);
        reference.forEach((value, index) => expectMatchingSchema(value, translated[index]));
    } else if (reference !== null && typeof reference === "object") {
        expect(translated).not.toBeNull();
        expect(typeof translated).toBe("object");
        expect(Object.keys(translated).sort()).toEqual(Object.keys(reference).sort());
        Object.keys(reference).forEach(key => {
            if (["id", "icon", "name", "type"].includes(key) && typeof reference[key] !== "object") {
                expect(translated[key]).toEqual(reference[key]);
            }
            expectMatchingSchema(reference[key], translated[key]);
        });
    } else {
        expect(typeof translated).toBe(typeof reference);
    }
}

test.each(["ru", "am"])("%s locale preserves the schema and machine identifiers", lang => {
    expectMatchingSchema(en, locales[lang]);
});

test.each(["en", "ru", "am"])("sign in submits credentials in %s", async lang => {
    signIn.mockResolvedValue({ error: { message: "Invalid credentials" } });
    render(<Singin data={locales[lang].signin} setPage={jest.fn()} />);

    fireEvent.change(screen.getByLabelText(locales[lang].signin.inputs[0].lable), { target: { value: "test@example.com" } });
    fireEvent.change(screen.getByLabelText(locales[lang].signin.inputs[1].lable), { target: { value: "Password123!" } });
    fireEvent.click(screen.getByRole("button", { name: locales[lang].signin.button }));

    await waitFor(() => expect(signIn).toHaveBeenCalledWith("test@example.com", "Password123!"));
});

test("switching sign-in language preserves entered credentials", async () => {
    const setPage = jest.fn();
    const { rerender } = render(<Singin data={en.signin} setPage={setPage} />);
    fireEvent.change(screen.getByLabelText(en.signin.inputs[0].lable), { target: { value: "test@example.com" } });
    fireEvent.change(screen.getByLabelText(en.signin.inputs[1].lable), { target: { value: "Password123!" } });
    rerender(<Singin data={am.signin} setPage={setPage} />);
    await waitFor(() => expect(screen.getByLabelText(am.signin.inputs[0].lable)).toHaveValue("test@example.com"));
    expect(screen.getByLabelText(am.signin.inputs[1].lable)).toHaveValue("Password123!");
});

test.each(["en", "ru", "am"])("sign up submits credentials in %s", async lang => {
    signUp.mockResolvedValue({ data: { user: { email: "test@example.com" } }, error: null });
    const data = locales[lang].signup;
    render(<Signup data={data} setPage={jest.fn()} />);
    data.signup_form.signup_form_inputs.forEach((input, index) => {
        fireEvent.change(screen.getByLabelText(input.lable), {
            target: { value: index === 0 ? "test@example.com" : "Password123!" },
        });
    });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: data.signup_form.button }));

    await waitFor(() => expect(signUp).toHaveBeenCalledWith("test@example.com", "Password123!", expect.any(String)));
});

test.each(["country", "industry"])("%s options retain stable values and recognize saved translations", field => {
    const canonical = en.companyInfo.fields[field].options;
    for (const locale of Object.values(locales)) {
        const options = locale.companyInfo.fields[field].options;
        const settingsOptions = locale.content.settings.companyFields[`${field}Options`];
        expect(options).toEqual(settingsOptions);
        options.forEach((option, index) => {
            expect(companyOptionValue(field, index)).toBe(canonical[index]);
            expect(normalizeCompanyOption(field, option)).toBe(canonical[index]);
        });
    }
    expect(normalizeCompanyOption(field, "Existing custom value")).toBe("Existing custom value");
});

test("company onboarding keeps selected values when the language changes", () => {
    const setPage = jest.fn();
    const { rerender } = render(<CompanyInfo data={en.companyInfo} email="test@example.com" setPage={setPage} />);
    fireEvent.change(screen.getByLabelText(en.companyInfo.fields.country.label), { target: { value: "Armenia" } });
    fireEvent.change(screen.getByLabelText(en.companyInfo.fields.industry.label), { target: { value: "Logistics" } });

    rerender(<CompanyInfo data={am.companyInfo} email="test@example.com" setPage={setPage} />);
    expect(screen.getByLabelText(am.companyInfo.fields.country.label)).toHaveValue("Armenia");
    expect(screen.getByLabelText(am.companyInfo.fields.industry.label)).toHaveValue("Logistics");
});

test("settings show legacy translated values and preserve edits across language changes", async () => {
    const companyData = locale => [
        { dbKey: "country", title: locale.content.settings.companyFields.country, value: "Армения", options: locale.content.settings.companyFields.countryOptions },
        { dbKey: "city", title: locale.content.settings.companyFields.city, value: "Yerevan" },
    ];
    const { container, rerender } = render(<SettingsForm title="Company" description="" data={companyData(en)} />);
    const select = container.querySelector("select");
    const city = container.querySelector("input");
    await waitFor(() => expect(select).toHaveValue("Armenia"));
    fireEvent.change(city, { target: { value: "Gyumri" } });
    fireEvent.change(select, { target: { value: "Georgia" } });

    rerender(<SettingsForm title="Company" description="" data={companyData(am)} />);
    expect(select).toHaveValue("Georgia");
    expect(city).toHaveValue("Gyumri");
});
