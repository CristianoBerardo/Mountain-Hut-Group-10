import { Mail } from "lucide-react";
import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { requestPasswordReset } from "../api/authAPI";
import "../App.css";
import Navbar from "../components/Navbar";
import "../styles/AuthTabs.css";
import "../styles/Login.css";

interface ForgotPasswordLocationState {
  email?: string;
  reason?: string;
}

function ForgotPassword() {
  const location = useLocation();
  const state = location.state as ForgotPasswordLocationState | null;
  const isMandatoryReset = state?.reason === "password_reset_required";

  const [email, setEmail] = useState(state?.email ?? "");
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccessMessage("");

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("Please enter your email address.");
      return;
    }

    setLoading(true);
    try {
      const response = await requestPasswordReset(trimmedEmail);
      setSuccessMessage(response.message);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not send password reset email.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-page">
      <Navbar />
      <div className="login-container">
        <div className="login-card">
          <h1>Forgot Password</h1>
          <p>
            Enter your email address and we will send you a link to reset your
            password. The link is valid for 24 hours.
          </p>

          {isMandatoryReset && (
            <div className="login-warning" role="alert">
              Your account was created with a temporary password. For security
              reasons, you must reset your password before logging in. Enter
              your email below to receive a reset link.
            </div>
          )}

          <form onSubmit={handleSubmit} className="login-form">
            <div className="form-group">
              <label htmlFor="forgot-email">Email</label>
              <div className="input-icon-container">
                <Mail size={20} />
                <input
                  id="forgot-email"
                  type="email"
                  placeholder="Enter your email *"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            {error && (
              <p className="login-error" role="alert">
                {error}
              </p>
            )}
            {successMessage && (
              <p className="login-info" role="status">
                {successMessage}
              </p>
            )}

            <button
              type="submit"
              className="nav-button login-button"
              disabled={loading}
            >
              {loading ? "Sending email..." : "Send reset email"}
            </button>
          </form>

          <Link to="/login" className="back-link">
            ← Back to Login
          </Link>
          {/* <Link to="/" className="back-link">
            ← Back to Home
          </Link> */}
        </div>
      </div>
    </div>
  );
}

export default ForgotPassword;
