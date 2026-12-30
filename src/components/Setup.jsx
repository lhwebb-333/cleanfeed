import { useState } from "react";
import { currentSetup, setupLink, describeSetup, hasSettings, readSetupFromUrl, clearSetupFromUrl, applySetup } from "../utils/setup";
import { shareOrCopy } from "../utils/share";
import { useEscape } from "../hooks/useEscape";

function Dialog({ title, children, onClose }) {
  useEscape(onClose);
  return (
    <div className="cf-modal-back" onClick={onClose}>
      <div className="cf-modal" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <h2 className="cf-modal-title">{title}</h2>
        {children}
      </div>
    </div>
  );
}

// Footer link: share your current settings as a link someone else can use.
export function SetupShare() {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const s = open ? currentSetup() : {};
  const lines = describeSetup(s);
  const share = async () => {
    const r = await shareOrCopy({ title: "Clean Feed", text: "I set up Clean Feed for you: the news, without the noise.", url: setupLink(s) });
    if (r === "copied") setNote("Link copied");
    else if (r === "shared") setNote("Shared");
  };
  return (
    <>
      <button className="cf-linkbtn" onClick={() => { setNote(""); setOpen(true); }}>Set it up for someone</button>
      {open && (
        <Dialog title="Set it up for someone" onClose={() => setOpen(false)}>
          {hasSettings(s) ? (
            <>
              <p className="cf-modal-text">This link opens Clean Feed with your current settings:</p>
              <ul className="cf-modal-list">{lines.map((l) => <li key={l}>{l}</li>)}</ul>
              <p className="cf-modal-note">They'll see this list and choose whether to use it. Nothing is stored anywhere but the link.</p>
              <div className="cf-modal-actions">
                <button className="cf-btn" onClick={share}>{note || "Share the link"}</button>
                <button className="cf-textbtn" onClick={() => setOpen(false)}>Close</button>
              </div>
            </>
          ) : (
            <>
              <p className="cf-modal-text">You're on the standard settings, so there's nothing to pass on yet. Set it up the way they'd like (mute politics, turn on family mode, add their state's local news, pick topics), then come back here for the link.</p>
              <div className="cf-modal-actions"><button className="cf-btn" onClick={() => setOpen(false)}>Got it</button></div>
            </>
          )}
        </Dialog>
      )}
    </>
  );
}

// Shown when someone opens a setup link: the list, and their choice.
export function SetupOffer() {
  const [offer, setOffer] = useState(() => (typeof window === "undefined" ? null : readSetupFromUrl()));
  if (!offer) return null;
  const decline = () => { clearSetupFromUrl(); setOffer(null); };
  const accept = () => { applySetup(offer); clearSetupFromUrl(); window.location.reload(); };
  return (
    <Dialog title="Someone set up Clean Feed for you" onClose={decline}>
      <p className="cf-modal-text">They picked these settings:</p>
      <ul className="cf-modal-list">{describeSetup(offer).map((l) => <li key={l}>{l}</li>)}</ul>
      <p className="cf-modal-note">You can change any of it later under Filters.</p>
      <div className="cf-modal-actions">
        <button className="cf-btn" onClick={accept}>Use these settings</button>
        <button className="cf-textbtn" onClick={decline}>Keep the standard feed</button>
      </div>
    </Dialog>
  );
}
