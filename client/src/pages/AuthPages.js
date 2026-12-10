import React, { useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import api from "../services/api";

const REGISTRATIONS = {
  candidate: {
    title: "Candidate Registration",
    eyebrow: "JOB SEEKER",
    role: "candidate",
    fields: ["city", "education", "graduationYear"]
  },
  company: {
    title: "Company Registration",
    eyebrow: "COMPANY OWNER",
    role: "company_owner",
    fields: ["companyName", "industry", "location", "phone", "website"]
  },
  instructor: {
    title: "Instructor Registration",
    eyebrow: "COURSE INSTRUCTOR",
    role: "instructor",
    fields: ["expertise", "experience", "phone"]
  }
};

export function RegistrationPage({ accountType }) {
  const navigate = useNavigate();
  const config = REGISTRATIONS[accountType] || REGISTRATIONS.candidate;
  const [form, setForm] = useState({
    name: "", email: "", phone: "", password: "", city: "", education: "",
    graduationYear: "", companyName: "", industry: "", location: "", website: "",
    expertise: "", experience: ""
  });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setMessage("");
    try {
      const payload = {
        name: form.name,
        email: form.email,
        phone: form.phone,
        password: form.password,
        role: config.role,
        profile: config.fields.reduce((profile, field) => ({ ...profile, [field]: form[field] }), {})
      };
      if (config.role === "company_owner") {
        payload.company = {
          name: form.companyName,
          email: form.email,
          phone: form.phone,
          website: form.website,
          industry: form.industry,
          location: form.location
        };
      }
      const { data } = await api.post("/auth/register", payload);
      if (data.data?.user?.emailVerified) {
        navigate("/login", {
          state: { signupCredentials: { email: form.email, password: form.password } }
        });
        return;
      }
      setMessage(data.message);
      if (data.data?.verificationToken) setMessage(`${data.message} Development verification token: ${data.data.verificationToken}`);
    } catch (err) {
      setError(err.response?.data?.message || "Registration failed.");
    }
  };

  const update = (event) => setForm({ ...form, [event.target.name]: event.target.value });
  return (
    <main className="auth-page">
      <form className="auth-card role-auth-card" onSubmit={submit}>
        <span className="eyebrow">{config.eyebrow}</span>
        <h1>{config.title}</h1>
        {error && <div className="alert" role="alert">{error}</div>}
        {message && <div className="success-alert" role="status">{message}</div>}
        <input required name="name" placeholder={config.role === "company_owner" ? "Owner full name" : "Full name"} value={form.name} onChange={update} />
        <input required type="email" name="email" placeholder="Email address" value={form.email} onChange={update} />
        {config.role === "candidate" && <>
          <input name="phone" placeholder="Mobile number" value={form.phone} onChange={update} />
          <input name="city" placeholder="City" value={form.city} onChange={update} />
          <input name="education" placeholder="Education" value={form.education} onChange={update} />
          <input name="graduationYear" placeholder="Graduation year" value={form.graduationYear} onChange={update} />
        </>}
        {config.role === "company_owner" && <>
          <input required name="companyName" placeholder="Company name" value={form.companyName} onChange={update} />
          <input name="industry" placeholder="Industry" value={form.industry} onChange={update} />
          <input name="location" placeholder="Company location" value={form.location} onChange={update} />
          <input name="phone" placeholder="Company phone" value={form.phone} onChange={update} />
          <input name="website" placeholder="Website" value={form.website} onChange={update} />
        </>}
        {config.role === "instructor" && <>
          <input name="phone" placeholder="Mobile number" value={form.phone} onChange={update} />
          <input name="expertise" placeholder="Area of expertise" value={form.expertise} onChange={update} />
          <input name="experience" placeholder="Teaching or industry experience" value={form.experience} onChange={update} />
        </>}
        <input required type="password" name="password" minLength="8" placeholder="Password (minimum 8 characters)" value={form.password} onChange={update} />
        <button className="primary-button" type="submit">Create Account</button>
        <p>Already registered? <Link to="/login">Login</Link></p>
      </form>
    </main>
  );
}

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const signupCredentials = location.state?.signupCredentials;
  const [form, setForm] = useState(() => signupCredentials || { email: "", password: "" });
  const [error, setError] = useState("");

  React.useEffect(() => {
    if (signupCredentials) {
      navigate(`${location.pathname}${location.search}${location.hash}`, {
        replace: true,
        state: null
      });
    }
  }, [location.hash, location.pathname, location.search, navigate, signupCredentials]);

  const submitLogin = async (event) => {
    event.preventDefault();
    setError("");
    try {
      const { data } = await api.post("/auth/login", form);
      const payload = data.data;
      localStorage.setItem("career_hub_token", payload.accessToken);
      localStorage.setItem("career_hub_refresh", payload.refreshToken);
      localStorage.setItem("career_hub_user", JSON.stringify(payload.user));
      navigate(`/dashboard/${payload.user.role}`);
    } catch (err) {
      setError(err.response?.data?.message || "Login failed.");
    }
  };
  return (
    <main className="auth-page">
      <form className="auth-card" onSubmit={submitLogin}>
        <span className="eyebrow">SECURE LOGIN</span>
        <h1>Welcome back</h1>
        {error && <div className="alert" role="alert">{error}</div>}
        <input required type="email" placeholder="Email address" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
        <input required type="password" placeholder="Password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
        <button className="primary-button" type="submit">Login</button>
        <p><Link to="/forgot-password">Forgot password?</Link></p>
        <p>New here? <Link to="/register/candidate">Candidate</Link> · <Link to="/register/company">Company</Link> · <Link to="/register/instructor">Instructor</Link></p>
      </form>
    </main>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const submit = async (event) => {
    event.preventDefault();
    setError("");
    try {
      const { data } = await api.post("/auth/forgot-password", { email });
      setMessage(data.data?.resetToken ? `${data.message} Development reset token: ${data.data.resetToken}` : data.message);
    } catch (err) { setError(err.response?.data?.message || "Request failed."); }
  };
  return <main className="auth-page"><form className="auth-card" onSubmit={submit}><span className="eyebrow">ACCOUNT RECOVERY</span><h1>Forgot password</h1>{error && <div className="alert">{error}</div>}{message && <div className="success-alert">{message}</div>}<input required type="email" placeholder="Registered email" value={email} onChange={(event) => setEmail(event.target.value)} /><button className="primary-button">Send Reset Instructions</button><p><Link to="/login">Back to login</Link></p></form></main>;
}

export function ResetPasswordPage() {
  const { token } = useParams();
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const submit = async (event) => {
    event.preventDefault();
    setError("");
    try {
      const { data } = await api.post("/auth/reset-password", { token, password });
      setMessage(data.message);
    } catch (err) { setError(err.response?.data?.message || "Reset failed."); }
  };
  return <main className="auth-page"><form className="auth-card" onSubmit={submit}><span className="eyebrow">PASSWORD RESET</span><h1>Set a new password</h1>{error && <div className="alert">{error}</div>}{message && <div className="success-alert">{message}</div>}<input required type="password" minLength="8" placeholder="New password" value={password} onChange={(event) => setPassword(event.target.value)} /><button className="primary-button">Reset Password</button></form></main>;
}

export function VerifyEmailPage() {
  const { token } = useParams();
  const [message, setMessage] = useState("Verifying...");
  const [error, setError] = useState("");
  React.useEffect(() => {
    api.post("/auth/verify-email", { token })
      .then(({ data }) => setMessage(data.message))
      .catch((err) => setError(err.response?.data?.message || "Verification failed."));
  }, [token]);
  return <main className="auth-page"><section className="auth-card">{error ? <div className="alert">{error}</div> : <div className="success-alert">{message}</div>}<Link className="primary-button" to="/login">Continue to Login</Link></section></main>;
}

export function ProtectedRoute({ children, allowedRoles }) {
  const [state, setState] = React.useState({ loading: true, user: null });
  const { role } = useParams();

  React.useEffect(() => {
    const storedUser = JSON.parse(localStorage.getItem("career_hub_user") || "null");
    if (!storedUser) {
      setState({ loading: false, user: null });
      return;
    }
    api.get("/auth/me")
      .then(({ data }) => {
        const user = data.data.user;
        localStorage.setItem("career_hub_user", JSON.stringify(user));
        setState({ loading: false, user });
      })
      .catch(() => setState({ loading: false, user: null }));
  }, []);

  if (state.loading) return <main className="auth-page"><div className="auth-card"><h1>Checking access...</h1></div></main>;
  if (!state.user) return <Navigate to="/login" replace />;
  if (!allowedRoles.includes(state.user.role)) return <Navigate to="/" replace />;
  if (role && role !== state.user.role) return <Navigate to={`/dashboard/${state.user.role}`} replace />;
  return children;
}
