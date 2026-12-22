import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import AddDriverForm from "./AddDriverForm";
import TableTr from "./table_tr";
import { replaceFleetVehicleDriver, sendInviteCodeEmail } from "../../../data/service";

jest.mock("../../../data/service", () => ({
    replaceFleetVehicleDriver: jest.fn(),
    sendInviteCodeEmail: jest.fn(),
}));

const vehicle = { id: 12, mark: "Toyota", invite_code: "OLD123", signeddriveremail: "old@example.com", wraped_at: "2025-01-01" };

beforeEach(() => {
    jest.clearAllMocks();
    replaceFleetVehicleDriver.mockImplementation((id, email, code) => Promise.resolve({ data: { invite_code: code }, error: null }));
    sendInviteCodeEmail.mockResolvedValue({ error: null });
});

test("opens replacement for the selected vehicle and sends the saved invite to the new driver", async () => {
    const random = jest.spyOn(Math, "random").mockReturnValue(0.1);
    const onClose = jest.fn();
    render(<AddDriverForm vehicles={[vehicle]} selectedVehicleId="12" onClose={onClose} />);
    expect(screen.getByRole("heading", { name: "Replace Driver" })).toBeInTheDocument();
    expect(screen.getByLabelText("Vehicle")).toHaveValue("12");
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "NEW@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Replace Driver" }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(replaceFleetVehicleDriver).toHaveBeenCalledWith("12", "new@example.com", expect.stringMatching(/^[A-Z0-9]{6}$/));
    const code = replaceFleetVehicleDriver.mock.calls[0][2];
    expect(sendInviteCodeEmail).toHaveBeenCalledWith({ email: "new@example.com", inviteCode: code });
    expect(code).not.toBe("OLD123");
    random.mockRestore();
});

test("resending to the same driver uses the existing code returned by the database", async () => {
    replaceFleetVehicleDriver.mockResolvedValue({ data: { invite_code: "OLD123" }, error: null });
    render(<AddDriverForm vehicles={[vehicle]} selectedVehicleId="12" onClose={jest.fn()} />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "OLD@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Replace Driver" }));

    await waitFor(() => expect(sendInviteCodeEmail).toHaveBeenCalledWith({ email: "old@example.com", inviteCode: "OLD123" }));
});

test("keeps the form open if saving fails or email fails, and does not send when saving fails", async () => {
    const onClose = jest.fn();
    const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
    replaceFleetVehicleDriver.mockResolvedValueOnce({ data: null, error: { message: "failed" } });
    const { unmount } = render(<AddDriverForm vehicles={[vehicle]} selectedVehicleId="12" onClose={onClose} />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "new@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Replace Driver" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not save the invitation");
    expect(sendInviteCodeEmail).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    unmount();

    sendInviteCodeEmail.mockResolvedValue({ error: { message: "email failed" } });
    render(<AddDriverForm vehicles={[vehicle]} selectedVehicleId="12" onClose={onClose} />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "new@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Replace Driver" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Copy the code or retry");
    expect(onClose).not.toHaveBeenCalled();
    consoleError.mockRestore();
});

test("the vehicle row exposes replacement and preserves its ongoing contract display", () => {
    const onInvite = jest.fn();
    render(<table><tbody>
        <TableTr vehicleData={vehicle} driverData={{ name: "Old Driver" }} contractData={{ id: 4, name: "Current contract" }} onInvite={onInvite} />
    </tbody></table>);
    expect(screen.getByText("Current contract")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Replace driver" }));
    expect(onInvite).toHaveBeenCalledTimes(1);
});
