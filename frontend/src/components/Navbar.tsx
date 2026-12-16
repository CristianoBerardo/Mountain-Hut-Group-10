import { MdLogin, MdLogout } from "react-icons/md";
import {
  canBookTable,
  canManageSlots,
  canReserveForHiker,
} from "../utils/roles";
import { useLocation, Link } from "react-router-dom";

function Navbar() {
  const location = useLocation();

  const token = sessionStorage.getItem("jwt_token");
  const username = sessionStorage.getItem("name");
  const role = sessionStorage.getItem("role");

  const isLoggedIn = !!token;
  const isAuthPage =
    location.pathname === "/login" ||
    location.pathname === "/register" ||
    location.pathname === "/forgot-password" ||
    location.pathname === "/reset-password";
  const isManageSlotsPage = location.pathname === "/slots";
  const isEmployeeReservePage = location.pathname === "/employee/reserve";
  const isAvailabilityPage = location.pathname === "/availability";
  const isReservationsPage = location.pathname === "/reservations";

  function handleLogout() {
    // Remove authentication information
    sessionStorage.removeItem("jwt_token");
    sessionStorage.removeItem("name");
    sessionStorage.removeItem("role");
    sessionStorage.removeItem("user_id");
    sessionStorage.removeItem("tableAvailabilitySearch");

    // Redirect to Home
    window.location.replace("/");
  }
  return (
    <nav className="navbar">
      <div className="navbar-links">
        <Link to="/" className="navbar-home-button">
          Home
        </Link>
        {!isAvailabilityPage && (
          <Link to="/availability" className="navbar-home-button">
            Check availability
          </Link>
        )}
        {isLoggedIn && canBookTable(role) && !isReservationsPage && (
          <Link to="/reservations" className="navbar-home-button">
            My reservations
          </Link>
        )}
        {isLoggedIn && canManageSlots(role) && !isManageSlotsPage && (
          <Link to="/slots" className="navbar-home-button">
            Meal slots
          </Link>
        )}
        {isLoggedIn && canReserveForHiker(role) && !isEmployeeReservePage && (
          <Link to="/employee/reserve" className="navbar-home-button">
            Reserve for hiker
          </Link>
        )}
      </div>
      {isLoggedIn ? (
        <button
          type="button"
          onClick={handleLogout}
          className="navbar-auth-button"
        >
          <MdLogout size={20} />
          Logout ({username} - {role})
        </button>
      ) : !isAuthPage ? (
        <Link to="/login" className="navbar-auth-button">
          <MdLogin size={20} />
          Login
        </Link>
      ) : null}
    </nav>
  );
}

export default Navbar;
