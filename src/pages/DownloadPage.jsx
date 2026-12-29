import { Link } from 'react-router-dom'
import { FiArrowLeft, FiArrowRight, FiInfo, FiShield, FiSmartphone } from 'react-icons/fi'
import PublicLayout from '../public/PublicLayout.jsx'
import seal from '../public/seal.webp'

export default function DownloadPage() {
  return <PublicLayout>
    <section className="public-section public-download" aria-labelledby="public-download-title"><div className="public-container">
      <Link className="public-text-link" to="/"><FiArrowLeft aria-hidden="true" /> Back to OroConnect</Link>
      <div className="public-download__grid">
        <div>
          <h1 id="public-download-title">OroConnect for Android</h1>
          <p className="public-download__lead">Appointments, barangay documents and community concerns, through the OroConnect resident application.</p>
          <div className="public-download__brand"><img src={seal} alt="Barangay 34 Oro Site official logo" width="96" height="96" /><p><strong>OroConnect</strong>Barangay 34 Oro Site, Legazpi City</p></div>
          <Link className="public-text-link" to="/#how-it-works">See how registration works <FiArrowRight aria-hidden="true" /></Link>
        </div>
        <div className="public-download__status">
          <span className="public-pill"><FiSmartphone aria-hidden="true" /> Release verification pending</span>
          <h2>Download availability pending</h2>
          <p>The official public Android download has not yet been verified. A download link will appear here when the signed release and its destination are approved.</p>
          <div className="public-note"><FiInfo aria-hidden="true" /><span>No APK is available from this page yet. Version, release date and minimum Android requirements will be published after verification.</span></div>
          <h3>Before the download is enabled</h3>
          <ul className="public-waiting"><li>Verified official release</li><li>Published version and file fingerprint</li><li>Approved download destination</li></ul>
          <p className="public-small">These are requirements, not a claim that the checks have passed.</p>
        </div>
      </div>
    </div></section>
    <section className="public-section public-section--line" aria-labelledby="public-install-title"><div className="public-container public-how">
      <div className="public-how__side">
        <h2 id="public-install-title">Install with confidence</h2>
        <p>When the official release is available.</p>
        <div className="public-note"><FiShield aria-hidden="true" /><span>Administrator login is separate from resident registration. Do not share your password, OTP or identity documents with unofficial download sources.</span></div>
      </div>
      <ol className="public-steps">{[
        'Use only the verified official download linked on this page.',
        'Follow the approved release’s Android installation instructions. Do not disable device security protections.',
        'Open OroConnect, complete registration and email verification, then wait for administrator approval.',
      ].map((text, index) => <li key={text}><span className="public-step-number" aria-hidden="true">{index + 1}</span><div><p>{text}</p></div></li>)}</ol>
    </div></section>
  </PublicLayout>
}
