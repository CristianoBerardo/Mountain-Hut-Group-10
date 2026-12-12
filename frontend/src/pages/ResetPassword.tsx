import { Eye, EyeOff, LockKeyhole } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { confirmPasswordReset } from "../api/authAPI";
import "../App.css";
import Navbar from "../components/Navbar";
import "../styles/AuthTabs.css";
import "../styles/Login.css";

function ResetPassword() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const token = searchParams.get("token")?.trim() ?? "";

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!token) {
      setError("Reset token is missing. Please request a new reset link.");
      return;
    }

    if (newPassword.length < 6) {
      setError("Password must contain at least 6 characters.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      await confirmPasswordReset(token, newPassword);
      void navigate("/login", {
        replace: true,
        state: {
          notice: "Your password has been updated. You can now log in.",
        },
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not reset your password. Please request a new link.",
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
          <h1>Reset Password</h1>
          <p>Choose a new password for your Mountain Hut account.</p>

          {!token ? (
            <>
              <p className="login-error" role="alert">
                This password reset link is missing or malformed. Please request
                a new one.
              </p>
              <Link to="/forgot-password" className="back-link">
                Request a new reset link
              </Link>
            </>
          ) : (
            <form onSubmit={handleSubmit} className="login-form">
              <div className="form-group">
                <label htmlFor="new-password">New Password</label>
                <div className="password-input-container">
                  <div className="input-icon-container">
                    <LockKeyhole size={20} />
                    <input
                      id="new-password"
                      type={showNewPassword ? "text" : "password"}
                      placeholder="New Password *"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      minLength={6}
                      required
                    />
                  </div>
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    aria-label={
                      showNewPassword ? "Hide password" : "Show password"
                    }
                  >
                    {showNewPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                  </button>
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="confirm-new-password">Confirm Password</label>
                <div className="password-input-container">
                  <div className="input-icon-container">
                    <LockKeyhole size={20} />
                    <input
                      id="confirm-new-password"
                      type={showConfirmPassword ? "text" : "password"}
                      placeholder="Confirm Password *"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      minLength={6}
                      required
                    />
                  </div>
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() =>
                      setShowConfirmPassword(!showConfirmPassword)
                    }
                    aria-label={
                      showConfirmPassword ? "Hide password" : "Show password"
                    }
                  >
                    {showConfirmPassword ? (
                      <EyeOff size={20} />
                    ) : (
                      <Eye size={20} />
                    )}
                  </button>
                </div>
              </div>

              {error && (
                <p className="login-error" role="alert">
                  {error}
                </p>
              )}

              <button
                type="submit"
                className="nav-button login-button"
                disabled={loading}
              >
                {loading ? "Updating password..." : "Reset password"}
              </button>
            </form>
          )}

          <Link to="/forgot-password" className="back-link">
            Request another reset email
          </Link>
          <Link to="/login" className="back-link">
            ← Back to Login
          </Link>
        </div>
      </div>
    </div>
  );
}

export default ResetPassword;
