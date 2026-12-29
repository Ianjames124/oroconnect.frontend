/**
 * OROCONNECT — public information pages and protected administrator routes
 */
import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import ProtectedRoute from '../components/ProtectedRoute.jsx'
import AdminPageArea, { PageErrorBoundary } from './AdminPageArea.jsx'

import LandingPage from '../pages/LandingPage.jsx'
import DownloadPage from '../pages/DownloadPage.jsx'

// The sign-in screens use the admin look, so they too are downloaded only when opened.
const Login = lazy(() => import('../pages/Login.jsx'))
const PasswordRecovery = lazy(() => import('../pages/PasswordRecovery.jsx'))

// Administrator pages are downloaded when first opened, and only behind ProtectedRoute, so
// visitors of the public pages never download them, nor the admin styles and fonts.
const Layout = lazy(() => import('../components/Layout.jsx'))
const Dashboard = lazy(() => import('../pages/Dashboard.jsx'))
const Documents = lazy(() => import('../pages/Documents.jsx'))
const DocumentTypes = lazy(() => import('../pages/DocumentTypes.jsx'))
const Residents = lazy(() => import('../pages/Residents.jsx'))
const ResidentImport = lazy(() => import('../pages/ResidentImport.jsx'))
const ResidentImportHistory = lazy(() => import('../pages/ResidentImportHistory.jsx'))
const LinkedAccounts = lazy(() => import('../pages/LinkedAccounts.jsx'))
const Appointments = lazy(() => import('../pages/Appointments.jsx'))
const AppointmentSettings = lazy(() => import('../pages/AppointmentSettings.jsx'))
const AppointmentAnnouncements = lazy(() => import('../pages/AppointmentAnnouncements.jsx'))
const BarangayOfficials = lazy(() => import('../pages/BarangayOfficials.jsx'))
const Announcements = lazy(() => import('../pages/Announcements.jsx'))
const Complaints = lazy(() => import('../pages/Complaints.jsx'))
const NotificationAnalytics = lazy(() => import('../admin/notifications/NotificationAnalytics.jsx'))
const SmsMessages = lazy(() => import('../admin/notifications/SmsMessages.jsx'))
const OcrAnalytics = lazy(() => import('../admin/ocr/OcrAnalytics.jsx'))
const IdentityVerification = lazy(() => import('../pages/IdentityVerification.jsx'))
const VerificationQueuePage = lazy(() => import('../pages/VerificationQueuePage.jsx'))
const ScheduledNotifications = lazy(() => import('../pages/ScheduledNotifications.jsx'))
const ActivityLogs = lazy(() => import('../pages/ActivityLogs.jsx'))
const Payments = lazy(() => import('../pages/Payments.jsx'))

/** A page outside the admin frame, with a plain wait and a message when it cannot be downloaded. */
const arriving = (page) => <PageErrorBoundary bare><Suspense fallback={<div className="min-h-screen bg-white" />}>{page}</Suspense></PageErrorBoundary>

export default function Router() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/download" element={<DownloadPage />} />
        <Route path="/login" element={arriving(<Login />)} />
        <Route path="/forgot-password" element={arriving(<PasswordRecovery />)} />

        <Route element={<ProtectedRoute />}>
          <Route element={arriving(<Layout />)}>
            <Route element={<AdminPageArea />}>
              <Route path="dashboard" element={<Dashboard />} />
              <Route path="documents" element={<Documents />} />
              <Route path="document-types" element={<DocumentTypes />} />
              <Route path="document-pricing" element={<Navigate to="/document-types" replace />} />
              <Route path="payments" element={<Payments />} />
              <Route path="residents" element={<Residents />} />
              <Route path="residents/import" element={<ResidentImport />} />
              <Route path="residents/import/history" element={<ResidentImportHistory />} />
              <Route path="linked-accounts" element={<LinkedAccounts />} />
              <Route path="appointments" element={<Appointments />} />
              <Route path="appointment-settings" element={<AppointmentSettings />} />
              <Route path="appointment-announcements" element={<AppointmentAnnouncements />} />
              <Route path="barangay-officials" element={<BarangayOfficials />} />
              <Route path="announcements" element={<Announcements />} />
              <Route path="complaints" element={<Complaints />} />
              <Route path="notifications" element={<NotificationAnalytics />} />
              <Route path="sms" element={<SmsMessages />} />
              <Route path="ocr" element={<OcrAnalytics />} />
              <Route path="identity-verification" element={<IdentityVerification />} />
              <Route path="verification-queue" element={<VerificationQueuePage />} />
              <Route path="scheduled-notifications" element={<ScheduledNotifications />} />
              <Route path="activity-logs" element={<ActivityLogs />} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
