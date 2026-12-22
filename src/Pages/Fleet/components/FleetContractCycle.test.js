import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import SignContract from "./SignContract";
import TableTr from "./table_tr";
import {
    archiveFleetSignedContractWrapDate, deleteFleetSignedContract, getFleetDriverAssignmentState, getUser,
    insertFleetSignedContract, updateDriverContract, updateVehicle,
} from "../../../data/service";

jest.mock("../../../data/service", () => ({
    archiveFleetSignedContractWrapDate: jest.fn(),
    deleteFleetSignedContract: jest.fn(),
    getFleetDriverAssignmentState: jest.fn(),
    getUser: jest.fn(),
    insertFleetSignedContract: jest.fn(),
    updateDriverContract: jest.fn(),
    updateVehicle: jest.fn(),
}));

const vehicle = { id: 1, invite_code: "A1", mark: "Toyota", left_img: "left", right_img: "right", wraped: true, wraped_at: "2020-01-01" };
const driver = { id: 5, carid: "A1", contractid: 10, email: "driver@example.com", name: "Driver" };
const oldContract = { id: 10, name: "Old", duration: "3m" };
const newContract = { id: 20, name: "New", duration: "3m" };

const openSelect = (label) => fireEvent.click(screen.getByText(label).parentElement.querySelector(".custom-select__trigger"));

beforeEach(() => {
    jest.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: "fleet" } }, error: null });
    archiveFleetSignedContractWrapDate.mockResolvedValue({ error: null });
    deleteFleetSignedContract.mockResolvedValue({ error: null });
    insertFleetSignedContract.mockResolvedValue({ error: null });
    updateDriverContract.mockResolvedValue({ error: null });
    updateVehicle.mockResolvedValue({ error: null });
});

test("fleet checkboxes return to photo check after the driver completes the contract", () => {
    const { container, rerender } = render(<table><tbody>
        <TableTr vehicleData={vehicle} driverData={driver} contractData={oldContract} />
    </tbody></table>);
    expect(container.querySelectorAll(".step--done")).toHaveLength(1);
    expect(screen.getByText("Photo check").parentElement).toHaveClass("step--pending");
    expect(screen.getByText("Wrapping").parentElement).toHaveClass("step--pending");
    expect(screen.getByText("Active").parentElement).toHaveClass("step--pending");

    rerender(<table><tbody>
        <TableTr vehicleData={{ ...vehicle, wraped_at: "2099-01-01" }} driverData={driver} contractData={oldContract} />
    </tbody></table>);
    expect(container.querySelectorAll(".step--done")).toHaveLength(4);

    rerender(<table><tbody>
        <TableTr vehicleData={{ ...vehicle, wraped_at: null, wraped: false, left_img: null, right_img: null }} driverData={driver} contractData={newContract} />
    </tbody></table>);
    expect(container.querySelectorAll(".step--done")).toHaveLength(1);
});

test("an active contract is disabled in the vehicle selector", () => {
    render(<SignContract drivers={[driver]} vehicles={[{ ...vehicle, wraped_at: "2099-01-01" }]} contracts={[oldContract, newContract]} onClose={jest.fn()} />);
    openSelect("Select Vehicle");
    const option = screen.getByText("Toyota (Contract in progress)");
    expect(option.closest(".custom-select__option")).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(option);
    expect(screen.getByRole("button", { name: "Assign Contract" })).toBeDisabled();
});

test("a completed driver can switch, archives the previous wrap date and resets the vehicle for photo check", async () => {
    getFleetDriverAssignmentState.mockResolvedValue({
        data: { driver, vehicle, contract: oldContract }, error: null,
    });
    const onAssigned = jest.fn();
    render(<SignContract drivers={[driver]} vehicles={[vehicle]} contracts={[oldContract, newContract]} onClose={jest.fn()} onAssigned={onAssigned} />);
    openSelect("Select Vehicle");
    fireEvent.click(screen.getByText("Toyota"));
    openSelect("Select Contract");
    fireEvent.click(screen.getByText("New"));
    fireEvent.click(screen.getByRole("button", { name: "Assign Contract" }));

    await waitFor(() => expect(onAssigned).toHaveBeenCalled());
    expect(archiveFleetSignedContractWrapDate).toHaveBeenCalledWith(10, "driver@example.com", "2020-01-01", "fleet");
    expect(updateDriverContract).toHaveBeenCalledWith(5, "20");
    expect(updateVehicle).toHaveBeenCalledWith(1, { left_img: null, right_img: null, wraped: false, wraped_at: null });
    expect(insertFleetSignedContract).toHaveBeenCalledWith(expect.objectContaining({ contract_id: 20, status: "in progress" }));
});

test("fresh database state blocks switching when the displayed contract appears complete", async () => {
    getFleetDriverAssignmentState.mockResolvedValue({
        data: { driver, vehicle: { ...vehicle, wraped_at: null }, contract: oldContract }, error: null,
    });
    render(<SignContract drivers={[driver]} vehicles={[vehicle]} contracts={[oldContract, newContract]} onClose={jest.fn()} />);
    openSelect("Select Vehicle");
    fireEvent.click(screen.getByText("Toyota"));
    openSelect("Select Contract");
    fireEvent.click(screen.getByText("New"));
    fireEvent.click(screen.getByRole("button", { name: "Assign Contract" }));

    expect(await screen.findByText("The driver cannot change contracts until the current contract has fully ended.")).toBeInTheDocument();
    expect(updateDriverContract).not.toHaveBeenCalled();
    expect(updateVehicle).not.toHaveBeenCalled();
});

test("a failed reset leaves the old contract in place and does not insert a new assignment", async () => {
    getFleetDriverAssignmentState.mockResolvedValue({
        data: { driver, vehicle, contract: oldContract }, error: null,
    });
    updateVehicle.mockResolvedValue({ error: { message: "reset failed" } });
    const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
    render(<SignContract drivers={[driver]} vehicles={[vehicle]} contracts={[oldContract, newContract]} onClose={jest.fn()} />);
    openSelect("Select Vehicle");
    fireEvent.click(screen.getByText("Toyota"));
    openSelect("Select Contract");
    fireEvent.click(screen.getByText("New"));
    fireEvent.click(screen.getByRole("button", { name: "Assign Contract" }));

    expect(await screen.findByText("The vehicle status could not be reset. The contract was not changed. Please try again.")).toBeInTheDocument();
    expect(updateDriverContract).not.toHaveBeenCalled();
    expect(insertFleetSignedContract).not.toHaveBeenCalled();
    consoleError.mockRestore();
});
