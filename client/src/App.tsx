import { Route, Routes } from 'react-router-dom';
import { Layout } from './components/layout/Layout';
import { ProtectedRoute } from './features/auth/ProtectedRoute';
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignupPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import MyAccountPage from './pages/MyAccountPage';
import AdminPage from './pages/AdminPage';
import StayPage from './pages/StayPage';
import RoomDetailPage from './pages/RoomDetailPage';
import ExperiencesPage from './pages/ExperiencesPage';
import FaqPage from './pages/FaqPage';
import PolicyPage from './pages/PolicyPage';
import BookPage from './pages/BookPage';
import BookingPage from './pages/BookingPage';
import MyBookingsPage from './pages/MyBookingsPage';
import ManagerArrivalsPage from './pages/ManagerArrivalsPage';
import ArrivalResponsePage from './pages/ArrivalResponsePage';
import NotFoundPage from './pages/NotFoundPage';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="stay" element={<StayPage />} />
        <Route path="stay/:slug" element={<RoomDetailPage />} />
        <Route path="experiences" element={<ExperiencesPage />} />
        <Route path="faq" element={<FaqPage />} />
        <Route path="about" element={<PolicyPage slug="about" />} />
        <Route path="privacy-policy" element={<PolicyPage slug="privacy-policy" />} />
        <Route path="terms" element={<PolicyPage slug="terms" />} />
        <Route path="cancellation-policy" element={<PolicyPage slug="cancellation-policy" />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="signup" element={<SignupPage />} />
        <Route path="forgot-password" element={<ForgotPasswordPage />} />
        <Route path="reset-password" element={<ResetPasswordPage />} />
        <Route path="arrival-response" element={<ArrivalResponsePage />} />
        <Route element={<ProtectedRoute />}>
          <Route path="my-account" element={<MyAccountPage />} />
          <Route path="my-bookings" element={<MyBookingsPage />} />
          <Route path="book/:slug" element={<BookPage />} />
          <Route path="booking/:reference" element={<BookingPage />} />
        </Route>
        <Route element={<ProtectedRoute role="staff" />}>
          <Route path="manager/arrivals" element={<ManagerArrivalsPage />} />
        </Route>
        <Route element={<ProtectedRoute role="admin" />}>
          <Route path="admin" element={<AdminPage />} />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
