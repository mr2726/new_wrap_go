import "../../../App.css";
import { useLanguage } from "../../../context/LanguageContext";
import { getFleetDriverContractState, getVehicleCampaignStartDate } from "../../../data/campaignDates";

function TableTr({ vehicleData, contractData, driverData, onInvite }) {
    const { data: pageData } = useLanguage();
    const tableText = pageData.fleet.tableRow;
  const vehicle = vehicleData || {};
  const contract = contractData || {};
  const driver = driverData || {};
  const { completed } = getFleetDriverContractState(driver, contract, vehicle);
  const inviteSent = Boolean(driver.name || vehicle.signeddriveremail);
  const photoChecked = Boolean(!completed && inviteSent && vehicle.left_img && vehicle.right_img);
  const wrapped = Boolean(photoChecked && vehicle.wraped);

    const formatStartDate = (vehicle) => {
        const startDate = getVehicleCampaignStartDate(vehicle);
        if (!startDate) return "-";

        return startDate.toLocaleDateString("en-US", {
            month: "short",
            day: "2-digit",
            year: "numeric",
        });
    };

  return (
    <tr>
        <td>
            <div>
                <p className='table_title'>{vehicle.mark || "-"} {vehicle.model || ""}</p>
                <p className='table_description'>{vehicle.year || "-"}</p>
                <p className='plate'>{vehicle.plate || "-"}</p>
            </div>
        </td>
        <td>
            <div>
                <img src={contract.document || "https://placehold.co/50x50.png"} alt={contract.name || "Contract Logo"} className='table_img' />
                <div>
                    <p className='table_title'>{contract.name || tableText.noContract}</p>
                    <p className='plate'>{contract.reclamtype === "side" ? tableText.oneSide : tableText.fullWrap}</p>
                </div>
            </div>
        </td>
        <td>
            <div>
                <div className={inviteSent ? "step--done" : "step--pending"}>
                    <div></div>
                    <p className="table_sub_title">{tableText.statusSteps.inviteSent}</p>
                    <p className='table_description'></p>
                </div>
                <div className={photoChecked ? "step--done" : "step--pending"}>
                    <div></div>
                    <p className="table_sub_title">{tableText.statusSteps.photoCheck}</p>
                    <p className='table_description'></p>
                </div>
                <div className={wrapped ? "step--done" : "step--pending"}>
                    <div></div>
                    <p className="table_sub_title">{tableText.statusSteps.wrapping}</p>
                    <p className='table_description'></p>
                </div>
                <div className={wrapped ? "step--done" : "step--pending"}>
                    <div></div>
                    <p className="table_sub_title">{tableText.statusSteps.active}</p>
                    <p className='table_description'></p>
                </div>
            </div>
        </td>
        <td>
            <div>
                <img src="https://placehold.co/50x50.png" alt="Driver" className='table_img' />
                <div>
                    <p className='table_title'>{driver.name || tableText.notAssigned}</p>
                    <p className='table_description'>{driver.phone || (!driver.name && vehicle.signeddriveremail) || "-"}</p>
                    {onInvite && <button type="button" className="add_form__ghost fleet-driver-replace" onClick={onInvite}>
                        {driver.name || vehicle.signeddriveremail ? tableText.replaceDriver : tableText.inviteDriver}
                    </button>}
                </div>
            </div>
        </td>
        
        <td><p className='table_title'>{contract.id ? formatStartDate(vehicle) : "-"}</p></td>
        <td><p className='table_title'>{driver.kmtoday || 0}</p></td>
        <td><p className='table_title'>{driver.zonehourse || 0}</p></td>
    </tr>
  );
}

export default TableTr;