import "../../../App.css";
import { useState } from "react";
import { useLanguage } from "../../../context/LanguageContext";
import { replaceFleetVehicleDriver, sendInviteCodeEmail } from "../../../data/service";

function AddDriverForm({ onClose, vehicles, selectedVehicleId = "" }) {
    const { data: pageData } = useLanguage();
    const formText = pageData.fleet.addDriverForm;
    const hasVehicles = Array.isArray(vehicles) && vehicles.length > 0;
    const generateInviteCode = () => {
        const symbols = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
        let code = "";

        for (let i = 0; i < 6; i += 1) {
            code += symbols[Math.floor(Math.random() * symbols.length)];
        }

        return code;
    };
    const [inviteCode, setInviteCode] = useState(() => generateInviteCode());
    const [isCopied, setIsCopied] = useState(false);
    const [vehicleId, setVehicleId] = useState(String(selectedVehicleId || ""));
    const [email, setEmail] = useState("");
    const [error, setError] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const selectedVehicle = vehicles?.find((vehicle) => String(vehicle.id) === vehicleId);
    const isReplacement = Boolean(selectedVehicle?.signeddriveremail);

    const handleRegenerate = () => {
        setInviteCode(generateInviteCode());
        setIsCopied(false);
    };

    const handleCopyInviteCode = async () => {
        try {
            await navigator.clipboard.writeText(inviteCode);
            setIsCopied(true);
        } catch (error) {
            console.error("Failed to copy invite code:", error);
        }
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (!hasVehicles || !vehicleId || !email.trim() || isSubmitting) return;
        setIsSubmitting(true);
        setError("");
        try {
            const driverEmail = email.trim().toLowerCase();
            const { data, error: replacementError } = await replaceFleetVehicleDriver(vehicleId, driverEmail, inviteCode);
            if (replacementError) {
                console.error("Failed to update vehicle with invite code:", replacementError);
                setError(formText.errors?.replace || "Could not save the invitation. Please try again.");
                return;
            }
            const savedCode = data?.invite_code || inviteCode;
            setInviteCode(savedCode);
            const { error: emailError } = await sendInviteCodeEmail({ email: driverEmail, inviteCode: savedCode });
            if (emailError) {
                console.error("Failed to send invite code email:", emailError);
                setError(formText.errors?.email || "The invitation was saved, but the email could not be sent. Copy the code or retry.");
                return;
            }
            onClose();
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="add_form_modal" onClick={onClose}>
            <div className="add_form" onClick={(event) => event.stopPropagation()}>
                <div className="add_form__header">
                    <h2 className="add_form_title">{isReplacement ? formText.replaceTitle : formText.title}</h2>
                    <p className="add_form__subtitle">{isReplacement ? formText.replaceSubtitle : formText.subtitle}</p>
                </div>
                <form className="add_form__grid" onSubmit={handleSubmit}>
                    <p className="add_form__note">{formText.note}</p>

                    <div className="form_group">
                        <label htmlFor="vehicle">{formText.fields.vehicle}</label>
                        <select id="vehicle" name="vehicle" required value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
                            <option value="">{hasVehicles ? formText.fields.vehiclePlaceholder : formText.fields.vehicleEmpty}</option>
                            {vehicles?.map((vehicle) => (
                                <option key={vehicle.id} value={vehicle.id}>{vehicle.year} {vehicle.mark} {vehicle.model}</option>
                            ))}
                        </select>
                    </div>

                    <div className="form_group">
                        <label htmlFor="email">{formText.fields.email}</label>
                        <input type="email" id="email" name="email" placeholder={formText.fields.emailPlaceholder} required value={email} onChange={(event) => setEmail(event.target.value)} />
                    </div>
                    <div className="form_group">
                        <label htmlFor="inviteCode">{formText.fields.inviteCode || "Invite Code"}</label>
                        <div className="invite_code_card">
                            <p className="generate_invite_code">{inviteCode}</p>
                            <div className="invite_code_actions">
                                <button type="button" className="add_form__ghost" onClick={handleRegenerate}>
                                    {formText.buttons.regenerate || "Regenerate"}
                                </button>
                                <button type="button" className="cta invite_code_copy" onClick={handleCopyInviteCode}>
                                    {isCopied ? (formText.buttons.copied || "Copied") : (formText.buttons.copy || "Copy")}
                                </button>
                            </div>
                        </div>
                    </div>
                    {error && <p className="signup_form__error" role="alert" style={{gridColumn: "1/-1"}}>{error}</p>}
                    <div className="add_form__actions">
                        <button type="button" className="add_form__ghost" onClick={onClose}>{formText.buttons.cancel}</button>
                        <button type="submit" className="cta" disabled={!hasVehicles || isSubmitting}>{isSubmitting ? formText.buttons.sending : isReplacement ? formText.buttons.replace : formText.buttons.submit}</button>
                    </div>
                </form>
            </div>
        </div>
    );
}

export default AddDriverForm;