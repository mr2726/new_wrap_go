import "../../../App.css";
import { useMemo, useState } from "react";
import CustomSelect from "./CustomSelect";
import { archiveFleetSignedContractWrapDate, deleteFleetSignedContract, getFleetDriverAssignmentState, getUser, insertFleetSignedContract, updateDriverContract, updateVehicle } from "../../../data/service";
import { useLanguage } from "../../../context/LanguageContext";
import { getFleetDriverContractState } from "../../../data/campaignDates";

function SignContract({ onClose, drivers = [], vehicles = [], contracts = [], assignedContracts = [], onAssigned }) {
  const { data: pageData } = useLanguage();
  const signText = pageData.fleet.signContract;
  const [selectedVehicleId, setSelectedVehicleId] = useState("");
  const [selectedContractId, setSelectedContractId] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [assignStatus, setAssignStatus] = useState({ type: "", text: "" });
  const findDriver = (vehicle) => vehicle?.invite_code && drivers.find(
    (driver) => String(driver.carid) === String(vehicle.invite_code)
  );

  const vehicleOptions = (vehicles || [])
        .map((vehicle) => {
          const driver = vehicle.invite_code && drivers.find(
            (item) => String(item.carid) === String(vehicle.invite_code)
          );
          const contract = [...assignedContracts, ...contracts].find((item) =>
            driver?.contractid !== null && driver?.contractid !== undefined && String(item.id) === String(driver.contractid)
          );
          const state = getFleetDriverContractState(driver, contract, vehicle);

          const label = [vehicle.mark, vehicle.model, vehicle.year].filter(Boolean).join(" ")
            || `${signText.vehicleFallback} ${vehicle.id}`;

          return {
            value: String(vehicle.id),
            label: `${vehicle.plate ? `${label} - ${vehicle.plate}` : label}${state.hasContract && !state.canChange ? ` (${signText.contractInProgress})` : ""}`,
            disabled: !state.canChange,
            logo: "",
          };
        })
        .filter(Boolean);

  const contractOptions = useMemo(
    () =>
      (contracts || []).map((contract) => {
        if (["completed", "complited"].includes(contract.status)) return null;
        else{
            return {
            value: String(contract.id),
            label: contract.name || `${signText.contractFallback} ${contract.id}`,
            logo: (
                <img
                src={contract.document || "https://placehold.co/50x50.png"}
                alt={contract.name || signText.contractFallback}
                style={{ width: 40, height: 40, objectFit: "cover", borderRadius: 8 }}
                />
            ),
            date: contract.created_at
                ? new Date(contract.created_at).toLocaleDateString("en-US", {
                    month: "short",
                    day: "2-digit",
                    year: "numeric",
                })
                : "",
            }
        };
      }).filter(Boolean),
    [contracts, signText.contractFallback]
  );

  const canAssign = Boolean(selectedVehicleId && selectedContractId && !isSubmitting);

  const handleAssignContract = async () => {
    if (!canAssign) return;
    setAssignStatus({ type: "", text: "" });

    const selectedVehicle = (vehicles || []).find(
      (vehicle) => String(vehicle.id) === String(selectedVehicleId)
    );
    const selectedDriver = findDriver(selectedVehicle);
    const driverEmail = (selectedDriver?.email || "").trim().toLowerCase();
    if (!selectedDriver || !driverEmail) {
      setAssignStatus({ type: "error", text: signText.alerts.noDriverAssigned });
      return;
    }

    setIsSubmitting(true);
    try {
      const [authResponse, assignmentResponse] = await Promise.all([
        getUser(),
        getFleetDriverAssignmentState(selectedDriver.id, selectedVehicle.id),
      ]);
      const fleetId = authResponse.data?.user?.id;
      if (authResponse.error || !fleetId || assignmentResponse.error || !assignmentResponse.data) {
        console.error("Error resolving fleet assignment:", authResponse.error || assignmentResponse.error);
        setAssignStatus({ type: "error", text: signText.alerts.assignFailed });
        return;
      }
      const { driver, vehicle, contract } = assignmentResponse.data;
      const state = getFleetDriverContractState(driver, contract, vehicle);
      if (!state.canChange) {
        setAssignStatus({ type: "error", text: signText.alerts.contractInProgress });
        return;
      }
      if (state.hasContract && String(driver.contractid) === String(selectedContractId)) {
        setAssignStatus({ type: "error", text: signText.alerts.sameContract });
        return;
      }
      if (state.hasContract && vehicle.wraped_at) {
        const { error } = await archiveFleetSignedContractWrapDate(driver.contractid, driverEmail, vehicle.wraped_at, fleetId);
        if (error) {
          console.error("Error archiving fleet contract:", error);
          setAssignStatus({ type: "error", text: signText.alerts.assignFailed });
          return;
        }
      }
      const restoreVehicle = async () => {
        if (!state.hasContract) return;
        const { error } = await updateVehicle(vehicle.id, {
          left_img: vehicle.left_img ?? null, right_img: vehicle.right_img ?? null,
          wraped: vehicle.wraped ?? null, wraped_at: vehicle.wraped_at ?? null,
        });
        if (error) console.error("Error restoring vehicle status:", error);
      };
      if (state.hasContract) {
        const { error } = await updateVehicle(vehicle.id, {
          left_img: null, right_img: null, wraped: false, wraped_at: null,
        });
        if (error) {
          console.error("Error resetting vehicle status:", error);
          setAssignStatus({ type: "error", text: signText.alerts.resetFailed });
          return;
        }
      }
      const { data: signedContract, error: signedContractError } = await insertFleetSignedContract({
        contract_id: Number(selectedContractId),
        fleet_id: fleetId,
        driver_email: driverEmail,
        signed_at: new Date().toISOString(),
        status: "in progress",
      });
      if (signedContractError) {
        console.error("Error saving fleet signed contract:", signedContractError);
        await restoreVehicle();
        setAssignStatus({ type: "error", text: signText.alerts.assignFailed });
        return;
      }
      const { error } = await updateDriverContract(selectedDriver.id, selectedContractId);
      if (error) {
        console.error("Error assigning contract:", error);
        if (signedContract?.id) {
          const { error: cleanupError } = await deleteFleetSignedContract(signedContract.id);
          if (cleanupError) console.error("Error removing unassigned fleet contract:", cleanupError);
        }
        await restoreVehicle();
        setAssignStatus({ type: "error", text: signText.alerts.assignFailed });
        return;
      }
      if (onAssigned) await onAssigned();
      setAssignStatus({ type: "success", text: signText.alerts.assigned });
      setTimeout(() => onClose(), 1200);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="add_form_modal" style={{alignItems: 'self-start', justifyContent: 'end'}} onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-content__header">
            <h2>{signText.title}</h2>
            <button type="button" className="add_form__ghost" style={{border: "none"}} onClick={onClose}>{signText.close}</button>
        </div>
        <div className="modal-content__body">
            <CustomSelect
              label={signText.selectDriver}
              options={vehicleOptions}
              value={selectedVehicleId}
              onChange={setSelectedVehicleId}
              isVehicle
            />

            <CustomSelect
              label={signText.selectContract}
              options={contractOptions}
              value={selectedContractId}
              onChange={setSelectedContractId}
            />
        </div>
        {assignStatus.text && (
            <p className={assignStatus.type === "success" ? "settings-form__status settings-form__status--success" : "signup_form__error"} style={{marginTop: "0.5em"}}>
                {assignStatus.text}
            </p>
        )}
        <div className="add_form__actions" style={{marginTop: '1em'}}>
            <button className="cta" style={{width: '100%'}} onClick={handleAssignContract} disabled={!canAssign}>
              {isSubmitting ? signText.submitting : signText.submit}
            </button>
        </div>
      </div>
    </div>
  );
}

export default SignContract;