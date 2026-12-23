import { getLatestDriverLocationsByEmails } from "./service";
import { supabase } from "./supabase";

jest.mock("./supabase", () => ({ supabase: { from: jest.fn() } }));

const setup = (...responses) => {
  const calls = [];
  supabase.from.mockImplementation((table) => {
    const call = { table };
    calls.push(call);
    const chain = {
      select: (columns) => { call.columns = columns; return chain; },
      or: (filter) => { call.filter = filter; return chain; },
      order: (column, options) => { call.order = [column, options]; return chain; },
      then: (resolve, reject) => Promise.resolve(responses.shift()).then(resolve, reject),
    };
    return chain;
  });
  return calls;
};

test("queries normalized, unique emails case-insensitively and orders by recorded_at", async () => {
  const data = [{ driver_email: "az@gmail.com", latitude: 40.2054394, longitude: 44.5336077 }];
  const calls = setup({ data, error: null });
  expect(await getLatestDriverLocationsByEmails([" AZ@gmail.com ", "az@gmail.com", "a_b@example.com"])).toEqual({ data, error: null });
  expect(calls).toEqual([{
    table: "driver_location_updates",
    columns: "driver_email, latitude, longitude",
    filter: 'driver_email.ilike."az@gmail.com",driver_email.ilike."a\\_b@example.com"',
    order: ["recorded_at", { ascending: false }],
  }]);
});

test("does not hide access errors behind an unordered fallback", async () => {
  const error = { code: "42501", message: "permission denied" };
  const calls = setup({ data: null, error });
  expect(await getLatestDriverLocationsByEmails(["az@gmail.com"])).toEqual({ data: null, error });
  expect(calls).toHaveLength(1);
});

test("falls back to created_at or unordered only when the sorting column is absent", async () => {
  const missing = { code: "PGRST204", message: "column does not exist" };
  const calls = setup({ error: missing }, { error: missing }, { data: [], error: null });
  expect(await getLatestDriverLocationsByEmails(["az@gmail.com"])).toEqual({ data: [], error: null });
  expect(calls.map((call) => call.order?.[0])).toEqual(["recorded_at", "created_at", undefined]);
});

test("does not query for unrelated drivers when there are no emails", async () => {
  const calls = setup();
  expect(await getLatestDriverLocationsByEmails([])).toEqual({ data: [], error: null });
  expect(calls).toHaveLength(0);
});
