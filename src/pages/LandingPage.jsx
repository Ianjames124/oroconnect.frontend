import { createElement } from 'react'
import { Link } from 'react-router-dom'
import { FiArrowRight, FiCalendar, FiCheck, FiCheckCircle, FiFileText, FiMapPin, FiMessageSquare, FiShield, FiSmartphone, FiUsers, FiZap } from 'react-icons/fi'
import MayonScene from '../admin-ui/today/MayonScene.jsx'
import { greeting, skyAt } from '../admin-ui/today/sky.js'
import PublicLayout from '../public/PublicLayout.jsx'
import ResidentAppIllustration from '../public/ResidentAppIllustration.jsx'
import PublicAnnouncements from '../public/PublicAnnouncements.jsx'
import { usePublicHour } from '../public/usePublicHour.js'
import seal from '../public/seal.webp'

const services = [
  { icon: FiCalendar, tone: 'gold', name: 'Online Appointments', text: 'Schedule appointments with barangay officials and monitor your requests.' },
  { icon: FiFileText, tone: 'blue', name: 'Barangay Documents', text: 'Request supported barangay documents and track their processing status.' },
  { icon: FiMessageSquare, tone: 'red', name: 'Complaints & Concerns', text: 'Submit community concerns and monitor their progress.' },
]
const benefits = [[FiShield, 'Secure and verified'], [FiZap, 'Convenient transactions'], [FiUsers, 'Accessible services'], [FiCheckCircle, 'Connected community']]
const steps = [
  ['Get the app', 'Download the official OroConnect Android application when the verified release is available.'],
  ['Enter your details', 'Prepare your personal information and the required identity documents.'],
  ['Verify your email', 'Complete email verification as part of your registration.'],
  ['Administrator review', 'Wait for authorized barangay staff to review and approve your account.'],
  ['Connect and access', 'Once approved, log in and access the supported barangay services.'],
]

/** Mayon and Oro Site as they look at this hour in Manila, like the admin's Today page. */
function Hero() {
  const hour = usePublicHour()
  const { lightText, colours } = skyAt(hour)
  return <section className="public-hero" id="home" aria-labelledby="public-hero-title" data-night={lightText || undefined} style={{ '--public-ground': colours['--g3'] }}>
    <div className="public-hero__sky">
      <MayonScene hour={hour} open />
      <div className="public-container public-hero__copy">
        <p className="public-hero__greeting"><span lang="fil">{greeting(hour)}</span>, Oro Site</p>
        <h1 id="public-hero-title">OroConnect</h1>
        <p className="public-hero__lead">Barangay services, made more accessible.</p>
        <p className="public-hero__description">Request barangay documents, schedule appointments, and submit community concerns through the OroConnect Android application.</p>
        <div className="public-hero__buttons">
          <Link className="public-button public-button--large" to="/download"><FiSmartphone aria-hidden="true" /> Get the Android App</Link>
          <a className="public-button public-button--large public-button--paper" href="#services">Explore services</a>
        </div>
      </div>
    </div>
    <div className="public-ground"><div className="public-container public-ground__inner">
      <ul className="public-benefits">{benefits.map(([icon, text]) => <li key={text}>{createElement(icon, { 'aria-hidden': true })}{text}</li>)}</ul>
      <p className="public-hero__availability">Android release availability pending verification. <Link to="/download">View download information</Link></p>
    </div></div>
  </section>
}

export default function LandingPage() {
  return <PublicLayout>
    <Hero />

    <section className="public-section" id="services" aria-labelledby="public-services-heading"><div className="public-container">
      <div className="public-heading"><h2 id="public-services-heading">What you can do in the app</h2><p>Resident requests are made in the Android app. This public website introduces the services.</p></div>
      <div className="public-services">{services.map(({ icon, tone, name, text }) => <Link className={`public-service public-service--${tone}`} to="/download" key={name}>
        <span className="public-service__icon">{createElement(icon, { 'aria-hidden': true })}</span>
        <h3>{name}</h3><p>{text}</p>
        <span className="public-service__more">In the Android app <FiArrowRight aria-hidden="true" /></span>
      </Link>)}</div>
    </div></section>

    <section className="public-section public-section--line" id="how-it-works" aria-labelledby="public-how-heading"><div className="public-container public-how">
      <div className="public-how__side">
        <h2 id="public-how-heading">How to get started</h2>
        <p>Identity checks and authorized administrator approval come before access.</p>
        <div className="public-note"><FiShield aria-hidden="true" /><span>For your protection, registration requires administrator review. A matching Master List name does not automatically approve an account.</span></div>
      </div>
      <ol className="public-steps">{steps.map(([title, description], index) => <li key={title}><span className="public-step-number" aria-hidden="true">{index + 1}</span><div><h3>{title}</h3><p>{description}</p></div></li>)}</ol>
    </div></section>

    <PublicAnnouncements />

    <section className="public-section public-section--line" id="about" aria-labelledby="public-about-heading"><div className="public-container public-about">
      <div className="public-about__seal"><img src={seal} alt="Barangay 34 Oro Site official logo" width="280" height="280" loading="lazy" /><span><FiMapPin aria-hidden="true" /> Oro Site, Legazpi City</span></div>
      <div className="public-about__copy">
        <h2 id="public-about-heading">Local services. One connected community.</h2>
        <p>OroConnect is a barangay service management application developed for Barangay 34 Oro Site, Legazpi City.</p>
        <p>It connects residents with supported barangay services through an Android application, while authorized administrators manage requests through a separate, protected portal.</p>
        <ul className="public-checks"><li><FiCheck aria-hidden="true" /> Resident access through Android</li><li><FiCheck aria-hidden="true" /> Identity review by authorized staff</li><li><FiCheck aria-hidden="true" /> A separate administrator portal</li></ul>
      </div>
    </div></section>

    <section className="public-app" id="get-the-app" aria-labelledby="public-download-heading"><div className="public-container public-app__inner">
      <div className="public-app__copy">
        <h2 id="public-download-heading">Your barangay, in your pocket.</h2>
        <p>Find app availability and installation guidance in one place.</p>
        <Link className="public-button public-button--large public-button--gold" to="/download">View download information <FiArrowRight aria-hidden="true" /></Link>
        <div className="public-release"><span className="public-pill">Release verification pending</span><h3>Only the official release</h3><p>A public download will be enabled after the signed APK, version, integrity and destination are verified. No development build is offered here.</p></div>
      </div>
      <ResidentAppIllustration />
    </div></section>

    <section className="public-privacy" id="privacy" aria-labelledby="public-privacy-heading"><div className="public-container public-privacy__inner"><FiShield aria-hidden="true" /><div>
      <h2 id="public-privacy-heading">Your information belongs in the right hands</h2>
      <p>This public page does not accept registration documents. Complete identity submission through the OroConnect app and authorized barangay process. Never share passwords, OTPs or ID images through public channels.</p>
      <p>This is a brief privacy notice, not a substitute for the application’s full privacy policy.</p>
    </div></div></section>
  </PublicLayout>
}
