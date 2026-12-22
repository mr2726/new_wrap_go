import TopMenu from '../../Components/TopMenu';
import Loader from '../../Components/Loader';
import "../../App.css";
import DashInfo from './components/DashInfo';
import TableTr from './components/table_tr';
import AddForm from './components/AddForm';
import AddDriverForm from './components/AddDriverForm';
import SignContract from './components/SignContract';
import { useCallback, useEffect, useState } from 'react';
import {
  getUser,
  getDriversByCarIds,
  getAllCampaignsByIds,
  getCampaignsByIds,
  getFleetBalance,
  getVehiclesByFleet,
  getEarnings,
} from '../../data/service';
import { useLanguage } from '../../context/LanguageContext';

function Dashboard({ setFleetPage }) {
    const { data: pageData } = useLanguage();
    const dashboardText = pageData.fleet.dashboard;
    const [addVehicleModal, setAddVehicleModal] = useState(false);
    const [addDriverModal, setAddDriverModal] = useState(false);
    const [inviteVehicleId, setInviteVehicleId] = useState("");
    const [signContractPopup, setSignContractPopup] = useState(false);

    // const [fleetData, setFleetData] = useState([]);
    const [vehicles, setVehicles] = useState([]);
    const [drivers, setDrivers] = useState([]);
    const [contracts, setContracts] = useState([]);
    const [assignedContracts, setAssignedContracts] = useState([]);
    const [earnTransactions, setEarnTransactions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [, setContractDay] = useState(() => new Date().toDateString());

    useEffect(() => {
        let timer;
        const schedule = () => {
            const now = new Date();
            const next = new Date(now);
            next.setHours(24, 0, 0, 0);
            timer = setTimeout(() => {
                setContractDay(next.toDateString());
                schedule();
            }, next.getTime() - now.getTime() + 100);
        };
        schedule();
        return () => clearTimeout(timer);
    }, []);

    const fetchDrivers = useCallback(async (inviteCodes) => {
        if (!inviteCodes || inviteCodes.length === 0) return;
        const { data, error } = await getDriversByCarIds(inviteCodes);

        if (error) {
            console.error("Error fetching drivers:", error);
        } else {
            setDrivers(data || []);
        }
    }, []);

    useEffect(() => {
        let mounted = true;
        const assignedIds = [...new Set([
            ...drivers.map((driver) => driver.contractid),
            ...vehicles.map((vehicle) => vehicle.driver_contract_id),
        ].filter((id) => id !== null && id !== undefined && id !== ""))];
        if (!assignedIds.length) {
            setAssignedContracts([]);
            return () => { mounted = false; };
        }
        getCampaignsByIds(assignedIds).then(({ data, error }) => {
            if (error) console.error("Error fetching assigned contracts:", error);
            else if (mounted) setAssignedContracts(data || []);
        });
        return () => { mounted = false; };
    }, [drivers, vehicles]);

    const fetchContracts = useCallback(async (contractCode) => {
        if (!contractCode || contractCode.length === 0) return;
        const {data, error} = await getAllCampaignsByIds(contractCode)
        if (error) {
            console.error("Error fetching contracts:", error);
        } else {
            setContracts(data);
        }
    }, []);

    const fetchFleets = useCallback(async () => {
        const { data: authData } = await getUser();
        const user = authData?.user;
        if (!user) return;
        const { data, error } = await getFleetBalance(user.id);

        if (error) {
            console.error("Error fetching fleets:", error);
        }else{
            const contractCodes = (data || [])
                .flatMap((f) => Array.isArray(f.contracts) ? f.contracts : [f.contracts])
                .filter(Boolean);
            await fetchContracts(contractCodes);
        }
    }, [fetchContracts]);

    const fetchVehicles = useCallback(async () => {
        const { data: authData } = await getUser();
        const user = authData?.user;
        if (!user) return;
        const { data, error } = await getVehiclesByFleet(user.id);

        if (error) {
            console.error("Error fetching vehicles:", error);
            setVehicles([]);
        } else {
            setVehicles(data || []);
            const inviteCodes = (data || []).map(v => v.invite_code).filter(Boolean);
            await fetchDrivers(inviteCodes);
        }
    }, [fetchDrivers]);

    const fetchTransactions = useCallback(async () => {
        const { data: authData } = await getUser();
        const user = authData?.user;
        if (!user) return;
        const { data, error } = await getEarnings(user.id)

        if (error) {
            console.error("Error fetching transactions:", error);
        } else {
            setEarnTransactions(data);
        }
    }, []);

    useEffect(() => {
        let isMounted = true;
        const loadDashboardData = async () => {
            setLoading(true);
            try {
                await Promise.all([
                    fetchVehicles(),
                    fetchFleets(),
                    fetchTransactions(),
                ]);
            } catch (err) {
                console.error("Error loading dashboard data:", err);
            } finally {
                if (isMounted) {
                    setLoading(false);
                }
            }
        };

        loadDashboardData();

        return () => {
            isMounted = false;
        };
    }, [fetchVehicles, fetchFleets, fetchTransactions]);

    // Calculate total km from all drivers
    const totalKm = (Array.isArray(drivers) ? drivers : []).reduce((sum, driver) => sum + Number(driver?.kmtoday || 0), 0);
    // const fleetBalance = Array.isArray(fleetData) ? Number(fleetData[0]?.balance || 0) : Number(fleetData?.balance || 0); // Earn This Month
    const earnThisMonth = (Array.isArray(earnTransactions) ? earnTransactions : []).reduce((sum, transaction) => sum + Number(transaction?.amount || 0), 0);


    return (
        <div className="fleet-dashboard">
            {loading && <Loader />}
            <TopMenu setFleetPage={setFleetPage} currentPage="dashboard" sendto="dashboard" />
            <div className='fleet__content'>
                <div className='fleet-dashboard__header'>
                    <h1 className='title'>{dashboardText.title}</h1>
                    <p className='description'>{dashboardText.description}</p>
                </div>

                <div className='DashInfo'>
                    <DashInfo info={{ type: "vehicles", title: dashboardText.cards.vehicles.title, value: vehicles.length, additionalInfo: dashboardText.cards.vehicles.meta }} />
                    <DashInfo info={{ type: "drivers", title: dashboardText.cards.drivers.title, value: drivers.length, additionalInfo: dashboardText.cards.drivers.meta }} />
                    <DashInfo info={{ type: "earn", title: dashboardText.cards.earnings.title, value: `AMD ${earnThisMonth.toLocaleString()}`, additionalInfo: dashboardText.cards.earnings.meta }} />
                    <DashInfo info={{ type: "km", title: dashboardText.cards.distance.title, value: `${totalKm.toLocaleString()} km`, additionalInfo: dashboardText.cards.distance.meta }} />
                </div>

                <div className='fleet__controls'>
                    <button className='cta add_vehicle' style={{marginRight: '1em'}} onClick={() => setAddVehicleModal(true)}>{dashboardText.actions.addVehicle}</button>
                    <button className='cta add_driver' style={{marginRight: '1em'}} onClick={() => { setInviteVehicleId(""); setAddDriverModal(true); }}>{dashboardText.actions.inviteDriver}</button>
                    <button className='cta sign_contract' style={{marginRight: '1em'}} onClick={() => setSignContractPopup(true)}>{dashboardText.actions.signContract}</button>
                </div>

                {addDriverModal && (
                    <AddDriverForm onClose={() => { setAddDriverModal(false); setInviteVehicleId(""); fetchVehicles(); }} vehicles={vehicles} selectedVehicleId={inviteVehicleId}/>
                )}
                {addVehicleModal && (
                    <AddForm onClose={() => { setAddVehicleModal(false); fetchVehicles(); }} />
                )}
                {signContractPopup && (
                    <SignContract
                        onClose={() => setSignContractPopup(false)}
                        drivers={drivers}
                        vehicles={vehicles}
                        contracts={contracts}
                        assignedContracts={assignedContracts}
                        onAssigned={fetchVehicles}
                    />
                )}

                <div className='fleet__table'>
                    <table>
                        <thead>
                            <tr>
                                {dashboardText.table.headers.map((header) => (
                                    <th key={header}>{header}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {vehicles && vehicles.length > 0 ? (
                                vehicles.map((vehicle) => (
                                    <TableTr
                                        key={vehicle.id}
                                        vehicleData={vehicle}
                                        driverData={drivers.find((driver) => String(driver.carid) === String(vehicle.invite_code))}
                                        onInvite={() => { setInviteVehicleId(String(vehicle.id)); setAddDriverModal(true); }}
                                        contractData={[...assignedContracts, ...contracts].find((contract) => {
                                            const matchedDriver = drivers.find((driver) => String(driver.carid) === String(vehicle.invite_code));
                                            const contractId = matchedDriver?.contractid ?? vehicle.driver_contract_id;
                                            return contractId !== null && contractId !== undefined && String(contract.id) === String(contractId);
                                        })}
                                    />
                                ))
                            ) : (
                                <tr>
                                    <td
                                        colSpan={dashboardText.table?.headers?.length || 7}
                                        style={{
                                            textAlign: "center",
                                            padding: "3em 1.5em",
                                            color: "var(--sign-secondary-color)",
                                            fontSize: "1em",
                                            fontFamily: "LufgaMedium, sans-serif"
                                        }}
                                    >
                                        {dashboardText.table?.empty || "You don't have an added Vehicle"}
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}

export default Dashboard;

