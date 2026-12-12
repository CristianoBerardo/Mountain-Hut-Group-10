import "./App.css";

// Configure the Router
import { BrowserRouter, Route, Routes } from "react-router-dom";

import ProtectedRoute from "./components/ProtectedRoute";
import CheckAvailability from "./pages/CheckAvailability";
import BookTable from "./pages/BookTable";
import Home from "./pages/Home";
import Login from "./pages/Login";
import ManageSlots from "./pages/ManageSlots";
import ManageReservations from "./pages/ManageReservations";
import Register from "./pages/Register";
import {
  BOOK_TABLE_ROLES,
  EMPLOYEE_RESERVATION_ROLES,
  MANAGE_SLOTS_ROLES,
} from "./utils/roles";
import EmployeeReserve from "./pages/EmployeeReserve";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/availability" element={<CheckAvailability />} />
        {/* MH-01: only hikers can book a table */}
        <Route
          path="/book"
          element={
            <ProtectedRoute allowedRoles={BOOK_TABLE_ROLES}>
              <BookTable />
            </ProtectedRoute>
          }
        />
        <Route
          path="/reservations"
          element={
            <ProtectedRoute allowedRoles={BOOK_TABLE_ROLES}>
              <ManageReservations />
            </ProtectedRoute>
          }
        />
        {/* MH-02: only employees define slot capacity */}
        <Route
          path="/slots"
          element={
            <ProtectedRoute allowedRoles={MANAGE_SLOTS_ROLES}>
              <ManageSlots />
            </ProtectedRoute>
          }
        />
        {/* MH-07: employees and wardens can reserve for an hiker */}
        <Route
          path="/employee/reserve"
          element={
            <ProtectedRoute allowedRoles={EMPLOYEE_RESERVATION_ROLES}>
              <EmployeeReserve />
            </ProtectedRoute>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
