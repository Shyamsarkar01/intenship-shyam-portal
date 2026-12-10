import React, { useEffect, useState } from "react";
import api from "../services/api";
import LoadingSpinner from "../components/LoadingSpinner";
import ErrorState from "../components/ErrorState";

export function CandidateProfilePage() {
  const empty = {
    headline: "", summary: "", city: "", phone: "", skills: "",
    education: [], experience: [], projects: [], certifications: [],
    portfolioUrl: "", linkedinUrl: ""
  };
  const [profile, setProfile] = useState(empty);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [resumeUrl, setResumeUrl] = useState("");
  const [completion, setCompletion] = useState(0);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/profiles/candidate/me");
      const item = data.data.profile;
      setProfile({
        headline: item.headline || "",
        summary: item.summary || "",
        city: item.city || "",
        phone: item.phone || "",
        skills: (item.skills || []).join(", "),
        education: item.education || [],
        experience: item.experience || [],
        projects: item.projects || [],
        certifications: item.certifications || [],
        portfolioUrl: item.portfolioUrl || "",
        linkedinUrl: item.linkedinUrl || ""
      });
      setResumeUrl(item.resumeUrl || "");
      setCompletion(item.completion || 0);
    } catch (err) {
      setError(err.response?.data?.message || "Candidate profile could not be loaded.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");
    try {
      await api.put("/profiles/candidate/me", {
        ...profile,
        skills: profile.skills.split(",").map((item) => item.trim()).filter(Boolean)
      });
      setMessage("Profile saved to database.");
    } catch (err) {
      setError(err.response?.data?.message || "Profile could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  const uploadPhoto = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append("photo", file);
    setError("");
    try {
      await api.post("/profiles/candidate/photo", form);
      setMessage("Profile photo uploaded.");
    } catch (err) {
      setError(err.response?.data?.message || "Photo upload failed.");
    }
  };

  const uploadResume = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append("resume", file);
    setError("");
    try {
      const { data } = await api.post("/profiles/candidate/resume", form);
      setResumeUrl(data.data.resumeUrl);
      setMessage("Resume uploaded.");
    } catch (err) {
      setError(err.response?.data?.message || "Resume upload failed.");
    }
  };

  const downloadResume = async () => {
    try {
      const response = await api.get("/profiles/candidate/resume/download", { responseType: "blob" });
      const url = window.URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = "candidate-resume.pdf";
      link.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.response?.data?.message || "Resume could not be downloaded.");
    }
  };

  const exportResumePdf = async () => {
    try {
      const response = await api.get("/profiles/candidate/resume/pdf", { responseType: "blob" });
      const url = window.URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = "candidate-resume.pdf";
      link.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.response?.data?.message || "Resume PDF could not be generated.");
    }
  };

  if (loading) return <main className="profile-page"><LoadingSpinner label="Loading candidate profile..." /></main>;
  if (error && !profile.headline && !profile.city) return <main className="profile-page"><ErrorState message={error} onRetry={load} /></main>;

  return (
    <main className="profile-page">
      <div className="profile-heading">
        <div><span>CANDIDATE PROFILE</span><h1>My Professional Profile</h1></div>
        <div className="profile-heading-actions"><span className="profile-completion">{completion}% profile complete</span><button type="button" className="secondary-button" onClick={exportResumePdf}>Export Resume PDF</button><label className="upload-button">Upload Photo<input type="file" accept=".jpg,.jpeg,.png,.webp" onChange={uploadPhoto} /></label></div>
      </div>
      {message && <div className="success-alert">{message}</div>}
      {error && <div className="alert">{error}</div>}
      <form className="profile-form" onSubmit={save}>
        <section>
          <h2>Personal and professional details</h2>
          <label>Professional headline<input value={profile.headline} onChange={(event) => setProfile({ ...profile, headline: event.target.value })} maxLength="160" /></label>
          <label>City<input value={profile.city} onChange={(event) => setProfile({ ...profile, city: event.target.value })} /></label>
          <label>Phone<input value={profile.phone} onChange={(event) => setProfile({ ...profile, phone: event.target.value })} /></label>
          <label>Skills (comma separated)<input value={profile.skills} onChange={(event) => setProfile({ ...profile, skills: event.target.value })} /></label>
          <label>Professional summary<textarea value={profile.summary} onChange={(event) => setProfile({ ...profile, summary: event.target.value })} maxLength="3000" /></label>
        </section>
        <section>
          <h2>Online presence</h2>
          <label>Portfolio URL<input type="url" value={profile.portfolioUrl} onChange={(event) => setProfile({ ...profile, portfolioUrl: event.target.value })} /></label>
          <label>LinkedIn URL<input type="url" value={profile.linkedinUrl} onChange={(event) => setProfile({ ...profile, linkedinUrl: event.target.value })} /></label>
        </section>
        <section>
          <h2>Resume</h2>
          <p>{resumeUrl ? "A PDF resume is stored for this profile." : "No resume uploaded yet."}</p>
          <label className="upload-button">Choose PDF Resume<input type="file" accept=".pdf,application/pdf" onChange={uploadResume} /></label>
          {resumeUrl && <button type="button" className="secondary-button" onClick={downloadResume}>Download Resume</button>}
        </section>
        <button className="primary-button" type="submit" disabled={saving}>{saving ? "Saving..." : "Save Profile"}</button>
      </form>
    </main>
  );
}

export function CompanyProfilePage() {
  const [company, setCompany] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/profiles/company/me");
      setCompany(data.data.company);
    } catch (err) {
      setError(err.response?.data?.message || "Company profile could not be loaded.");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const { data } = await api.put("/profiles/company/me", company);
      setCompany(data.data.company);
      setMessage("Company profile saved to database.");
    } catch (err) {
      setError(err.response?.data?.message || "Company profile could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  const uploadLogo = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append("logo", file);
    setError("");
    try {
      await api.post("/profiles/company/logo", form);
      setMessage("Company logo uploaded.");
      await load();
    } catch (err) {
      setError(err.response?.data?.message || "Logo upload failed.");
    }
  };

  const uploadDocuments = async (event) => {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;
    const form = new FormData();
    files.forEach((file) => form.append("documents", file));
    setError("");
    try {
      await api.post("/profiles/company/documents", form);
      setMessage("Verification documents submitted for review.");
      await load();
    } catch (err) {
      setError(err.response?.data?.message || "Document upload failed.");
    }
  };

  if (loading) return <main className="profile-page"><LoadingSpinner label="Loading company profile..." /></main>;
  if (error && !company) return <main className="profile-page"><ErrorState message={error} onRetry={load} /></main>;

  return (
    <main className="profile-page">
      <div className="profile-heading"><div><span>COMPANY PROFILE</span><h1>{company.name}</h1></div><label className="upload-button">Upload Logo<input type="file" accept=".jpg,.jpeg,.png,.webp" onChange={uploadLogo} /></label></div>
      {message && <div className="success-alert">{message}</div>}
      {error && <div className="alert">{error}</div>}
      <form className="profile-form" onSubmit={save}>
        <section>
          <h2>Company details</h2>
          <label>Company name<input required value={company.name || ""} onChange={(event) => setCompany({ ...company, name: event.target.value })} /></label>
          <label>Company email<input required type="email" value={company.email || ""} onChange={(event) => setCompany({ ...company, email: event.target.value })} /></label>
          <label>Phone<input value={company.phone || ""} onChange={(event) => setCompany({ ...company, phone: event.target.value })} /></label>
          <label>Website<input type="url" value={company.website || ""} onChange={(event) => setCompany({ ...company, website: event.target.value })} /></label>
        </section>
        <section>
          <h2>Business profile</h2>
          <label>Industry<input value={company.industry || ""} onChange={(event) => setCompany({ ...company, industry: event.target.value })} /></label>
          <label>Company size<input value={company.size || ""} onChange={(event) => setCompany({ ...company, size: event.target.value })} /></label>
          <label>Location<input value={company.location || ""} onChange={(event) => setCompany({ ...company, location: event.target.value })} /></label>
          <label>Description<textarea value={company.description || ""} onChange={(event) => setCompany({ ...company, description: event.target.value })} /></label>
        </section>
        <section>
          <h2>Business verification</h2>
          <div className="profile-status">
            Verification status: <strong>{company.status}</strong>
            {company.verified && <span className="verified-badge"> Verified company</span>}
          </div>
          <label>Verification details<textarea value={company.verificationDetails || ""} onChange={(event) => setCompany({ ...company, verificationDetails: event.target.value })} /></label>
          <label className="upload-button">Upload registration / tax documents<input type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={uploadDocuments} /></label>
          {company.verificationDocuments?.length > 0 && <p>{company.verificationDocuments.length} document(s) submitted.</p>}
          {company.rejectionReason && <div className="alert">Rejection reason: {company.rejectionReason}</div>}
        </section>
        <button className="primary-button" type="submit" disabled={saving}>{saving ? "Saving..." : "Save Company"}</button>
      </form>
    </main>
  );
}
