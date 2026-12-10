import React, { useCallback, useEffect, useState } from "react";
import { BrowserRouter, Link, Navigate, Route, Routes, useNavigate, useParams } from "react-router-dom";
import "./App.css";
import "./learning.css";
import api from "./services/api";
import LoadingSpinner from "./components/LoadingSpinner";
import ErrorState from "./components/ErrorState";
import PageNotFound from "./components/PageNotFound";
import { AboutPage, ContactPage, PrivacyPage, TermsPage } from "./pages/FoundationPages";
import { CandidateProfilePage, CompanyProfilePage } from "./pages/ProfilePages";
import {
  RegistrationPage, LoginPage, ForgotPasswordPage, ResetPasswordPage,
  VerifyEmailPage, ProtectedRoute
} from "./pages/AuthPages";
import AdminDashboard from "./pages/AdminPages";
import InstructorDashboard from "./pages/InstructorDashboard";
import CommunicationPage from "./pages/CommunicationPages";
import CareerIntelligencePage from "./pages/CareerPages";
import CompanyPanel from "./pages/CompanyPanel";


function Navbar() {
  const [open, setOpen] = useState(false);
  const user = JSON.parse(localStorage.getItem("career_hub_user") || "null");
  const logout = async () => {
    try {
      await api.post("/auth/logout", { refreshToken: localStorage.getItem("career_hub_refresh") });
    } catch (_error) {
      // Local logout remains safe even when the API is unavailable.
    }
    localStorage.removeItem("career_hub_token");
    localStorage.removeItem("career_hub_refresh");
    localStorage.removeItem("career_hub_user");
    window.location.href = "/";
  };
  return (
    <nav className="navbar">
      <Link className="brand" to="/"><span className="brand-mark">SH</span><span>SHREE SHYAM<br /><small>CAREER HUB</small></span></Link>
      <button className="menu-button" onClick={() => setOpen(!open)} aria-label="Menu">☰</button>
      <div className={`nav-links ${open ? "open" : ""}`}>
        <Link to="/">Home</Link><Link to="/jobs">Find Jobs</Link><Link to="/internships">Internships</Link>
        <Link to="/courses">Courses</Link><Link to="/about">About Us</Link>
        {user ? <>
          <Link className="nav-login" to="/dashboard">Dashboard</Link>
          <button className="nav-register" onClick={logout}>Logout</button>
        </> : <>
          <Link className="nav-login" to="/login">Login</Link>
          <Link className="nav-register" to="/register">Register</Link>
        </>}
      </div>
    </nav>
  );
}

function Footer() {
  return (
    <footer>
      <div className="footer-grid">
        <div><div className="brand footer-brand"><span className="brand-mark">SH</span><span>SHREE SHYAM<br /><small>CAREER HUB</small></span></div>
          <p>Your complete career ecosystem for jobs, internships and learning.</p></div>
        <div><h4>Explore</h4><Link to="/jobs">Find Jobs</Link><Link to="/internships">Internships</Link><Link to="/courses">Courses</Link></div>
        <div><h4>Support</h4><Link to="/contact">Contact Us</Link><Link to="/privacy-policy">Privacy Policy</Link><Link to="/terms">Terms</Link></div>
        <div><h4>Get updates</h4><p>Weekly jobs and course offers.</p><div className="newsletter"><input placeholder="Your email" /><button>Subscribe</button></div></div>
      </div>
      <div className="footer-bottom">© 2026 Shree Shyam Career Hub. All rights reserved.</div>
    </footer>
  );
}

function JobCard({ job, onApply }) {
  const company = job.company || {};
  const saveJob = async () => {
    await api.put(`/profiles/candidate/saved/job/${job._id}`);
  };
  return (
    <article className="job-card">
      {job.featured && <span className="featured">Featured</span>}
      {job.isSample && <p className="sample-content-tag">SAMPLE LISTING · not a real vacancy</p>}
      <div className="company-row"><span className="company-logo">{company.logo || (company.name || "C").charAt(0)}</span><div><h3>{job.title}</h3><p>{company.name || "Hiring Company"}</p></div></div>
      <div className="job-meta"><span>📍 {job.location}</span><span>💼 {job.jobType}</span><span>💰 {job.salary}</span></div>
      <div className="skill-row">{(job.skills || []).map((skill) => <span key={skill}>{skill}</span>)}</div>
      <Link className="job-detail-link" to={`/jobs/${job._id}`}>View Job Details</Link>
      <button className="secondary-button" onClick={saveJob}>Save Job</button>
      <button className="card-button" onClick={() => onApply?.(job)}>Apply Now</button>
    </article>
  );
}

function Home() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [jobs, setJobs] = useState([]);
  const [internships, setInternships] = useState([]);
  const [courses, setCourses] = useState([]);
  const [companyCount, setCompanyCount] = useState(0);
  useEffect(() => {
    Promise.allSettled([
      api.get("/jobs"),
      api.get("/internships"),
      api.get("/courses"),
      api.get("/profiles/companies")
    ]).then(([jobResult, internshipResult, courseResult, companyResult]) => {
      if (jobResult.status === "fulfilled") {
        const value = jobResult.value.data;
        setJobs(value.data?.length ? value.data : value.length ? value : []);
      }
      if (internshipResult.status === "fulfilled") {
        const value = internshipResult.value.data;
        setInternships(value.data?.length ? value.data : value.length ? value : []);
      }
      if (courseResult.status === "fulfilled") {
        const value = courseResult.value.data;
        setCourses(value.data?.length ? value.data : value.length ? value : []);
      }
      if (companyResult.status === "fulfilled") {
        const value = companyResult.value.data;
        setCompanyCount(value.data?.pagination?.total || value.data?.companies?.length || 0);
      }
    });
  }, []);
  return (
    <>
      <section className="hero">
        <div className="hero-content">
          <span className="eyebrow">BUILD YOUR DREAM CAREER</span>
          <h1>Find the right <em>opportunity.</em><br />Learn. Grow. Succeed.</h1>
          <p>Discover jobs, internships and expert-led courses in one professional career ecosystem.</p>
          <div className="search-box">
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Job title, skills or company" />
            <button onClick={() => navigate(`/jobs?q=${encodeURIComponent(query)}`)}>Search Jobs</button>
          </div>
          <div className="hero-stats"><div><strong>{jobs.length}</strong><span>Active Jobs</span></div><div><strong>{companyCount}</strong><span>Companies</span></div><div><strong>{courses.length}</strong><span>Courses</span></div></div>
        </div>
        <div className="hero-visual">
          <div className="visual-ring"></div>
          <div className="floating-card card-top"><span>🏆</span><div><strong>Career Growth</strong><small>Explore opportunities</small></div></div>
          <div className="profile-illustration">👩🏽‍💼</div>
          <div className="floating-card card-bottom"><span>✓</span><div><strong>Application Sent</strong><small>Track in one place</small></div></div>
        </div>
      </section>
      <section className="section">
        <div className="section-heading"><div><span>EXPLORE OPPORTUNITIES</span><h2>Popular Job Categories</h2></div><Link to="/jobs">View All →</Link></div>
        <div className="category-grid">
          {[["💻","Information Technology"],["📊","Business & Finance"],["🎨","Design & Creative"],["📣","Marketing"],["⚙️","Engineering"],["🏥","Healthcare"]].map(([icon,title]) =>
            <Link className="category-card" to="/jobs" key={title}><span>{icon}</span><div><h3>{title}</h3><p>View opportunities</p></div><b>›</b></Link>)}
        </div>
      </section>
      <section className="section soft-section">
        <div className="section-heading"><div><span>LATEST OPENINGS</span><h2>Featured Jobs</h2></div><Link to="/jobs">View All Jobs →</Link></div>
        <div className="cards-grid">{jobs.length ? jobs.slice(0, 6).map((job) => <JobCard key={job._id} job={job} onApply={() => navigate("/login")} />) : <p className="empty-state">No approved jobs are available yet.</p>}</div>
      </section>
      <section className="section internship-section">
        <div className="section-heading"><div><span>GAIN REAL EXPERIENCE</span><h2>Latest Internships</h2></div><Link to="/internships">Explore Internships →</Link></div>
        <div className="cards-grid">{internships.length ? internships.slice(0, 6).map((item) => <article className="course-card" key={item._id}><span className="internship-tag">{item.durationDays} Days</span>{item.isSample && <p className="sample-content-tag">SAMPLE LISTING · not a real opportunity</p>}<h3>{item.title}</h3><p>{item.company?.name}</p><div className="course-meta"><span>📍 {item.workMode}</span><span>💰 {item.stipend}</span></div><button className="card-button" onClick={() => navigate("/login")}>Apply Internship</button></article>) : <p className="empty-state">No approved internships are available yet.</p>}</div>
      </section>
      <section className="section soft-section">
        <div className="section-heading"><div><span>UPSKILL WITH EXPERTS</span><h2>Popular Courses</h2></div><Link to="/courses">Browse Courses →</Link></div>
        <div className="cards-grid">{courses.length ? courses.slice(0, 6).map((course) => <CourseCard key={course._id} course={course} />) : <p className="empty-state">No approved courses are available yet.</p>}</div>
      </section>
    </>
  );
}

function CourseCard({ course }) {
  const navigate = useNavigate();
  const addToCart = async () => {
    await api.put(`/courses/cart/${course._id}`);
  };
  const addToWishlist = async () => {
    await api.put(`/courses/wishlist/${course._id}`);
  };
  return (
    <article className="course-card">
      <div className="course-thumb">{course.category?.slice(0, 1) || "C"}<span>{course.level}</span></div>
      <p className="course-category">{course.category}</p>
      {course.isSample && <p className="sample-content-tag">SAMPLE COURSE · not official Shyam Institute content</p>}
      <h3>{course.title}</h3>
      <p className="instructor">By {course.company?.name || course.instructor?.name || "Expert Instructor"}</p>
      <div className="course-meta"><span>⭐ {course.rating || "New"}</span><span>🕒 {course.duration || "Flexible"}</span></div>
      <div className="price-row"><strong>{Number(course.discountedPrice ?? course.price) === 0 ? "Free" : `₹${course.discountedPrice ?? course.price}`}</strong>{course.discountedPrice && course.discountedPrice < course.price && <del>₹{course.price}</del>}<button onClick={() => navigate(`/courses/${course._id}`)}>View Course</button></div>
      <div className="course-actions"><button onClick={addToWishlist}>Wishlist</button><button onClick={addToCart}>Add to Cart</button></div>
    </article>
  );
}

function loadRazorpayCheckout() {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = resolve;
    script.onerror = () => reject(new Error("Razorpay Checkout could not be loaded."));
    document.body.appendChild(script);
  });
}

function JobsPage() {
  const [jobs, setJobs] = useState([]);
  const [search, setSearch] = useState("");
  const [location, setLocation] = useState("");
  const [jobType, setJobType] = useState("");
  const [category, setCategory] = useState("");
  const [featured, setFeatured] = useState(false);
  const [sort, setSort] = useState("-createdAt");
  const [pagination, setPagination] = useState({ page: 1, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const loadJobs = useCallback((page = 1) => {
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ page, limit: "12", sort });
    if (search) params.set("search", search);
    if (location) params.set("location", location);
    if (jobType) params.set("jobType", jobType);
    if (category) params.set("category", category);
    if (featured) params.set("featured", "true");
    api.get(`/jobs?${params}`)
      .then((r) => {
        setJobs(r.data.data?.jobs || []);
        setPagination(r.data.data?.pagination || { page: 1, pages: 1 });
      })
      .catch(() => setError("Jobs could not be loaded from the server."))
      .finally(() => setLoading(false));
  }, [search, location, jobType, category, featured, sort]);
  useEffect(() => { loadJobs(1); }, [loadJobs]);
  return <main className="page"><div className="page-header"><span>OPPORTUNITIES</span><h1>Find Your Next Job</h1><p>Browse verified roles and clearly marked sample listings.</p></div><div className="filter-bar"><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search title, skill or company" /><input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Location" /><select value={jobType} onChange={(e) => setJobType(e.target.value)}><option value="">All Job Types</option><option>Full-time</option><option>Part-time</option><option>Remote</option><option>Hybrid</option><option>Contract</option></select><select value={category} onChange={(e) => setCategory(e.target.value)}><option value="">All Categories</option><option>Information Technology</option><option>Business & Finance</option><option>Design & Creative</option><option>Marketing</option><option>Engineering</option><option>Healthcare</option></select><select value={sort} onChange={(e) => setSort(e.target.value)}><option value="-createdAt">Newest</option><option value="createdAt">Oldest</option><option value="-deadline">Deadline</option></select><button onClick={() => loadJobs(1)}>Search</button></div><label className="featured-filter"><input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} /> Featured jobs only</label>{loading ? <LoadingSpinner label="Loading jobs..." /> : error ? <ErrorState message={error} onRetry={() => loadJobs(pagination.page)} /> : jobs.length ? <><div className="cards-grid page-grid">{jobs.map((job) => <JobCard key={job._id} job={job} onApply={() => alert("Sign in to apply for this position")} />)}</div><div className="pagination-controls">{Array.from({ length: pagination.pages }, (_, index) => index + 1).map((page) => <button key={page} className={page === pagination.page ? "active" : ""} onClick={() => loadJobs(page)}>{page}</button>)}</div></> : <p className="empty-state">No approved jobs match your search.</p>}</main>;
}

function JobDetailsPage() {
  const { id } = useParams();
  const [job, setJob] = useState(null);
  const [coverLetter, setCoverLetter] = useState("");
  const [applying, setApplying] = useState(false);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    api.get(`/jobs/${id}`)
      .then(({ data }) => setJob(data.data.job))
      .catch((err) => setError(err.response?.data?.message || "Job details could not be loaded."))
      .finally(() => setLoading(false));
  }, [id]);
  if (loading) return <main className="page"><LoadingSpinner label="Loading job details..." /></main>;
  if (error) return <main className="page"><ErrorState message={error} /></main>;
  if (!job) return null;
  return (
    <main className="page">
      <article className="job-detail">
        {job.featured && <span className="featured">Featured</span>}
        <span className="eyebrow">{job.category || "JOB OPPORTUNITY"}</span>
        {job.isSample && <p className="sample-content-tag">SAMPLE LISTING · not a real vacancy</p>}
        <h1>{job.title}</h1>
        <p>{job.company?.name || "Hiring Company"} · {job.location || "Location flexible"}</p>
        <div className="job-detail-meta">
          <span>{job.jobType}</span><span>{job.salary || "Salary not disclosed"}</span>
          <span>{job.experience || "Experience flexible"}</span>
          <span>{job.vacancies || 1} vacancy(s)</span>
          {job.deadline && <span>Deadline: {new Date(job.deadline).toLocaleDateString()}</span>}
        </div>
        <h2>Job description</h2><p>{job.description || "No description provided."}</p>
        <h2>Qualification</h2><p>{job.qualification || "Not specified"}</p>
        <h2>Required skills</h2><div className="skill-row">{(job.skills || []).map((skill) => <span key={skill}>{skill}</span>)}</div>
        <textarea className="application-cover-letter" placeholder="Cover letter (optional)" value={coverLetter} onChange={(event) => setCoverLetter(event.target.value)} />
        <button className="primary-button" disabled={applying} onClick={async () => {
          const user = JSON.parse(localStorage.getItem("career_hub_user") || "null");
          if (!user) {
            setMessage("Please log in as a candidate to apply.");
            return;
          }
          setApplying(true);
          setMessage("");
          try {
            await api.post("/applications", {
              listingType: "job",
              listing: job._id,
              listingTypeModel: "Job",
              coverLetter
            });
            setMessage("Application submitted successfully.");
          } catch (err) {
            setMessage(err.response?.data?.message || "Application could not be submitted.");
          } finally {
            setApplying(false);
          }
        }}>{applying ? "Submitting..." : "Apply Now"}</button>
        {message && <p className="success-alert">{message}</p>}
      </article>
    </main>
  );
}

function InternshipsPage() {
  const [internships, setInternships] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [duration, setDuration] = useState("");
  const [workMode, setWorkMode] = useState("");
  const [pagination, setPagination] = useState({ page: 1, pages: 1 });
  const load = useCallback(async (page = 1) => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), limit: "12" });
    if (search) params.set("search", search);
    if (duration) params.set("durationDays", duration);
    if (workMode) params.set("workMode", workMode);
    try {
      const { data } = await api.get(`/internships?${params}`);
      setInternships(data.data?.internships || []);
      setPagination(data.data?.pagination || { page: 1, pages: 1 });
    } finally {
      setLoading(false);
    }
  }, [search, duration, workMode]);
  useEffect(() => { load(1); }, [load]);
  return (
    <main className="page">
      <div className="page-header"><span>START YOUR JOURNEY</span><h1>Internship Portal</h1></div>
      <div className="filter-bar">
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search internship or skill" />
        <select value={duration} onChange={(event) => setDuration(event.target.value)}><option value="">All durations</option>{[30,45,60,90,120].map((days) => <option key={days} value={days}>{days} days</option>)}</select>
        <select value={workMode} onChange={(event) => setWorkMode(event.target.value)}><option value="">All work modes</option><option>Remote</option><option>On-site</option><option>Hybrid</option></select>
      </div>
      {loading ? <LoadingSpinner label="Loading internships..." /> : internships.length ? <>
        <div className="cards-grid page-grid">{internships.map((item) => (
          <article className="course-card" key={item._id}>
            <span className="internship-tag">{item.durationDays} Days</span>
            {item.isSample && <p className="sample-content-tag">SAMPLE LISTING · not a real opportunity</p>}
            <h3>{item.title}</h3>
            <p>{item.company?.name}</p>
            <div className="course-meta"><span>📍 {item.workMode}</span><span>💰 {item.stipend || "Unpaid"}</span></div>
            {item.startDate && <p>Starts: {new Date(item.startDate).toLocaleDateString()}</p>}
            {item.endDate && <p>Ends: {new Date(item.endDate).toLocaleDateString()}</p>}
            <Link className="card-button" to={`/internships/${item._id}`}>View Internship</Link>
            <button className="secondary-button" onClick={async () => {
              await api.put(`/profiles/candidate/saved/internship/${item._id}`);
            }}>Save Internship</button>
          </article>
        ))}</div>
        {pagination.pages > 1 && <div className="pagination-controls">{Array.from({ length: pagination.pages }, (_, index) => index + 1).map((page) => <button key={page} className={page === pagination.page ? "active" : ""} onClick={() => load(page)}>{page}</button>)}</div>}
      </> : <p className="empty-state">No approved internships match your search.</p>}
    </main>
  );
}

function InternshipDetailsPage() {
  const { id } = useParams();
  const [internship, setInternship] = useState(null);
  const [coverLetter, setCoverLetter] = useState("");
  const [message, setMessage] = useState("");
  useEffect(() => {
    api.get(`/internships/${id}`)
      .then(({ data }) => setInternship(data.data.internship))
      .catch((err) => setMessage(err.response?.data?.message || "Internship could not be loaded."));
  }, [id]);
  if (!internship) return <main className="page">{message ? <ErrorState message={message} /> : <LoadingSpinner label="Loading internship..." />}</main>;
  return (
    <main className="page">
      <article className="job-detail">
        <span className="eyebrow">INTERNSHIP</span>
        {internship.isSample && <p className="sample-content-tag">SAMPLE LISTING · not a real opportunity</p>}
        <h1>{internship.title}</h1>
        <p>{internship.company?.name} · {internship.workMode}</p>
        <div className="job-detail-meta">
          <span>{internship.durationDays} days</span><span>{internship.stipend || "Unpaid"}</span>
          {internship.location && <span>{internship.location}</span>}
          {internship.certificate && <span>Certificate included</span>}
          {internship.startDate && <span>Starts {new Date(internship.startDate).toLocaleDateString()}</span>}
          {internship.endDate && <span>Ends {new Date(internship.endDate).toLocaleDateString()}</span>}
          {internship.deadline && <span>Deadline {new Date(internship.deadline).toLocaleDateString()}</span>}
        </div>
        <h2>Description</h2><p>{internship.description || "No description provided."}</p>
        <h2>Skills</h2><div className="skill-row">{(internship.skills || []).map((skill) => <span key={skill}>{skill}</span>)}</div>
        <textarea className="application-cover-letter" placeholder="Cover letter (optional)" value={coverLetter} onChange={(event) => setCoverLetter(event.target.value)} />
        <button className="primary-button" onClick={async () => {
          try {
            await api.post("/applications", { listingType: "internship", listing: internship._id, listingTypeModel: "Internship", coverLetter });
            setMessage("Internship application submitted.");
          } catch (err) {
            setMessage(err.response?.data?.message || "Application could not be submitted.");
          }
        }}>Apply Now</button>
        {message && <p className="success-alert">{message}</p>}
      </article>
    </main>
  );
}

function CoursesPage() {
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [level, setLevel] = useState("");
  const [price, setPrice] = useState("");
  const [sort, setSort] = useState("-createdAt");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ pages: 1, total: 0 });
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ sort, page: String(page) });
    if (search) params.set("search", search);
    if (category) params.set("category", category);
    if (level) params.set("level", level);
    if (price) params.set("price", price);
    try {
      const { data } = await api.get(`/courses?${params}`);
      setCourses(data.data?.courses || []);
      setPagination(data.data?.pagination || { pages: 1, total: 0 });
    } catch (err) {
      setError(err.response?.data?.message || "Courses could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [search, category, level, price, sort, page]);
  useEffect(() => { load(); }, [load]);
  return (
    <main className="page">
      <div className="page-header"><span>LEARN FROM EXPERTS</span><h1>Professional Courses</h1></div>
      <div className="filter-bar">
        <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search course or category" />
        <select value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }}><option value="">All categories</option><option>Development</option><option>Design</option><option>Marketing</option><option>Business</option><option>IT & Software</option><option>Data Science</option><option>Communication</option><option>Career Skills</option></select>
        <select value={level} onChange={(event) => { setLevel(event.target.value); setPage(1); }}><option value="">All levels</option><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select>
        <select value={price} onChange={(event) => { setPrice(event.target.value); setPage(1); }}><option value="">Free and paid</option><option value="free">Free</option><option value="paid">Paid</option></select>
        <select value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }}><option value="-createdAt">Newest</option><option value="-rating">Top rated</option><option value="-enrollmentCount">Most enrolled</option><option value="discountedPrice">Lowest price</option><option value="-discountedPrice">Highest price</option></select>
      </div>
      {loading ? <LoadingSpinner label="Loading courses..." /> : error ? <ErrorState message={error} onRetry={load} /> : courses.length ?
        <div className="cards-grid page-grid">{courses.map((course) => <CourseCard key={course._id} course={course} />)}</div> :
        <p className="empty-state">No approved courses match your search.</p>}
      {!loading && pagination.pages > 1 && <div className="pagination-controls">
        <button disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Previous</button>
        <span>Page {page} of {pagination.pages} · {pagination.total} courses</span>
        <button disabled={page >= pagination.pages} onClick={() => setPage((current) => current + 1)}>Next</button>
      </div>}
    </main>
  );
}

function CompaniesPage() {
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  useEffect(() => {
    api.get(`/profiles/companies${search ? `?search=${encodeURIComponent(search)}` : ""}`)
      .then(({ data }) => setCompanies(data.data?.companies || []))
      .finally(() => setLoading(false));
  }, [search]);
  return (
    <main className="page">
      <div className="page-header"><span>SAMPLE AND VERIFIED EMPLOYERS</span><h1>Explore Companies</h1></div>
      <div className="filter-bar"><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search company, industry or location" /></div>
      {loading ? <LoadingSpinner label="Loading companies..." /> : (
        <div className="company-public-grid">{companies.map((company) => (
          <article className="company-public-card" key={company._id}>
            <h2>{company.name}{company.isSample && <span className="sample-content-tag">Sample organization</span>}{company.verified && <span className="verified-badge">Verified</span>}</h2>
            <p>{company.industry || "Industry not specified"}</p>
            <p>📍 {company.location || "Location not specified"}</p>
            <p>{company.description || "No description provided."}</p>
            <Link to={`/companies/${company._id}`}>View company profile →</Link>
          </article>
        ))}</div>
      )}
    </main>
  );
}

function CompanyPublicProfile() {
  const { id } = useParams();
  const [company, setCompany] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api.get(`/profiles/companies/${id}`)
      .then(({ data }) => setCompany(data.data.company))
      .finally(() => setLoading(false));
  }, [id]);
  if (loading) return <main className="page"><LoadingSpinner label="Loading company profile..." /></main>;
  if (!company) return <main className="page"><ErrorState message="Company profile not found." /></main>;
  return (
    <main className="page">
      <article className="company-detail">
        <span className="eyebrow">COMPANY PROFILE</span>
        <h1>{company.name}{company.verified && <span className="verified-badge">Verified company</span>}</h1>
        <p><strong>Industry:</strong> {company.industry || "-"}</p>
        <p><strong>Size:</strong> {company.size || "-"}</p>
        <p><strong>Location:</strong> {company.location || "-"}</p>
        {company.website && <p><strong>Website:</strong> <a href={company.website} target="_blank" rel="noreferrer">{company.website}</a></p>}
        <p>{company.description || "No company description available."}</p>
      </article>
    </main>
  );
}

function LMSPage() {
  const { id } = useParams();
  const [course, setCourse] = useState(null);
  const [history, setHistory] = useState(null);
  const [certificate, setCertificate] = useState(null);
  const [quizzes, setQuizzes] = useState([]);
  const [message, setMessage] = useState("");
  useEffect(() => {
    Promise.all([
      api.get(`/lms/courses/${id}`),
      api.get(`/lms/courses/${id}/history`),
      api.get(`/lms/courses/${id}/quizzes`),
      api.get("/certificates/mine")
    ]).then(([courseResponse, historyResponse, quizResponse, certificateResponse]) => {
      setCourse(courseResponse.data.data.course);
      setHistory(historyResponse.data.data);
      setQuizzes(quizResponse.data.data.quizzes || []);
      setCertificate((certificateResponse.data.data.certificates || []).find((item) => item.type === "course" && item.course?._id === id) || null);
    }).catch((err) => setMessage(err.response?.data?.message || "Learning content could not be loaded."));
  }, [id]);
  if (!course) return <main className="page">{message ? <ErrorState message={message} /> : <LoadingSpinner label="Loading learning course..." />}</main>;
  const markLesson = async (module, lessonIndex) => {
    const lessonId = `${module.title}-${lessonIndex}`;
    const progressResponse = await api.patch(`/lms/courses/${id}/lesson/${encodeURIComponent(lessonId)}`, { durationWatchedSeconds: 300 });
    if (progressResponse.data.data.certificate) {
      setCertificate(progressResponse.data.data.certificate);
      setMessage("Course complete. Your certificate is ready.");
    }
    const response = await api.get(`/lms/courses/${id}/history`);
    setHistory(response.data.data);
  };
  return (
    <main className="page">
      <article className="job-detail course-detail">
        <span className="eyebrow">LEARNING MANAGEMENT SYSTEM</span>
        <h1>{course.title}</h1>
        {history && <div className="profile-status">Course progress: <strong>{history.progress}%</strong>{history.completedAt && " · Completed"}</div>}
        {certificate && <p className="success-alert">Certificate issued: {certificate.certificateNumber} <button type="button" onClick={async () => {
          const response = await api.get(`/certificates/${certificate._id}/pdf`, { responseType: "blob" });
          const url = window.URL.createObjectURL(response.data);
          const link = document.createElement("a");
          link.href = url;
          link.download = `${certificate.certificateNumber}.pdf`;
          link.click();
          window.URL.revokeObjectURL(url);
        }}>Download certificate</button></p>}
        <h2>Course modules</h2>
        {(course.modules || []).map((module, moduleIndex) => (
          <div className="course-module" key={`${module.title}-${moduleIndex}`}>
            <strong>{module.title}</strong>
            {(module.lessons || []).map((lesson, lessonIndex) => (
              <div key={`${lesson.title}-${lessonIndex}`}>
                <p>{lesson.title} · {lesson.duration || "Flexible"}</p>
                {lesson.videoUrl && <a href={lesson.videoUrl} target="_blank" rel="noreferrer">Watch video lecture</a>}
                <button type="button" onClick={() => markLesson(module, lessonIndex)}>Mark lesson complete</button>
              </div>
            ))}
          </div>
        ))}
        <h2>PDF notes and learning materials</h2>
        {(course.learningMaterials || []).length ? course.learningMaterials.map((material, index) => (
          <button type="button" className="secondary-button" key={`${material.name}-${index}`} onClick={async () => {
            const response = await api.get(`/lms/courses/${id}/materials/${index}`, { responseType: "blob" });
            const url = window.URL.createObjectURL(response.data);
            const link = document.createElement("a");
            link.href = url;
            link.download = material.name;
            link.click();
            window.URL.revokeObjectURL(url);
          }}>{material.name}</button>
        )) : <p>No PDF notes or materials uploaded.</p>}
        <h2>Assignments</h2>
        {(course.assignments || []).length ? course.assignments.map((assignment, index) => (
          <div className="course-module" key={`${assignment.title}-${index}`}><strong>{assignment.title}</strong><p>{assignment.description}</p>{assignment.dueDate && <small>Due {new Date(assignment.dueDate).toLocaleDateString()} · {assignment.maxMarks} marks</small>}</div>
        )) : <p>No assignments available.</p>}
        <h2>Quizzes and final assessment</h2>
        {quizzes.length ? quizzes.map((quiz) => (
          <div className="course-module" key={quiz._id}><strong>{quiz.title}</strong><p>{quiz.type} · {quiz.questionCount} questions · {quiz.durationMinutes} minutes · {quiz.passingScore}% to pass</p><button type="button" onClick={async () => {
            const answer = window.prompt("Enter a test answer as JSON array: [{\"questionIndex\":0,\"selectedOption\":0}]");
            if (!answer) return;
            try {
              const response = await api.post(`/lms/quizzes/${quiz._id}/attempt`, { answers: JSON.parse(answer) });
              setMessage(`Quiz score: ${response.data.data.attempt.score}/${response.data.data.attempt.maxScore}`);
            } catch (err) { setMessage(err.response?.data?.message || "Quiz submission failed."); }
          }}>Start assessment</button></div>
        )) : <p>No quizzes or assessments available.</p>}
        {history?.learningHistory?.length > 0 && <><h2>Learning history</h2>{history.learningHistory.slice().reverse().map((item, index) => <p key={`${item.lessonId}-${index}`}>{item.moduleTitle} / {item.lessonTitle} - {item.watchedAt ? new Date(item.watchedAt).toLocaleString() : ""}</p>)}</>}
        {message && <p className="success-alert">{message}</p>}
      </article>
    </main>
  );
}

function CourseDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [course, setCourse] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [review, setReview] = useState({ rating: 5, title: "", comment: "" });
  const [message, setMessage] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [purchasing, setPurchasing] = useState(false);
  useEffect(() => {
    Promise.all([api.get(`/courses/${id}`), api.get(`/courses/${id}/reviews`)])
      .then(([courseResponse, reviewResponse]) => {
        setCourse(courseResponse.data.data.course);
        setReviews(reviewResponse.data.data.reviews || []);
      })
      .catch((err) => setMessage(err.response?.data?.message || "Course could not be loaded."));
  }, [id]);
  if (!course) return <main className="page">{message ? <ErrorState message={message} /> : <LoadingSpinner label="Loading course..." />}</main>;
  const price = Number(course.discountedPrice ?? course.price ?? 0);
  const submitReview = async (event) => {
    event.preventDefault();
    try {
      await api.post(`/courses/${id}/reviews`, review);
      const response = await api.get(`/courses/${id}/reviews`);
      setReviews(response.data.data.reviews || []);
      setMessage("Review submitted.");
    } catch (err) {
      setMessage(err.response?.data?.message || "Review could not be submitted.");
    }
  };
  const purchaseCourse = async () => {
    setPurchasing(true);
    setMessage("");
    let checkoutOpened = false;
    try {
      const response = await api.post("/payments/order", { purpose: "course", reference: course._id, couponCode });
      const orderData = response.data.data;
      if (orderData.free) {
        setMessage("Free course enrolled. Opening your course...");
        navigate(`/learn/${course._id}`);
        return;
      }
      await loadRazorpayCheckout();
      const checkout = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.order.amount,
        currency: orderData.order.currency,
        name: "SHREE SHYAM CAREER HUB",
        description: course.title,
        order_id: orderData.order.id,
        handler: async (paymentResponse) => {
          try {
            await api.post("/payments/verify", { ...paymentResponse, paymentId: orderData.paymentId });
            setMessage("Payment verified. Opening your course...");
            navigate(`/learn/${course._id}`);
          } catch (err) {
            setMessage(err.response?.data?.message || "Payment verification failed. Contact support before retrying.");
            setPurchasing(false);
          }
        },
        modal: {
          ondismiss: () => {
            setMessage("Checkout was cancelled.");
            setPurchasing(false);
          }
        }
      });
      checkout.on("payment.failed", (paymentResponse) => {
        setMessage(paymentResponse.error?.description || "Payment failed. Please try again.");
        setPurchasing(false);
      });
      checkout.open();
      checkoutOpened = true;
    } catch (err) {
      setMessage(err.response?.data?.message || err.message || "Checkout could not be started.");
    } finally {
      if (!checkoutOpened) setPurchasing(false);
    }
  };
  return (
    <main className="page">
      <article className="job-detail course-detail">
        <span className="eyebrow">{course.category || "COURSE"}</span>
        {course.isSample && <p className="sample-content-tag">SAMPLE COURSE · not official Shyam Institute content</p>}
        <h1>{course.title}</h1>
        <p>By {course.company?.name || course.instructor?.name || "Expert Instructor"} · {course.level} · {course.language}</p>
        <div className="job-detail-meta"><span>{price === 0 ? "Free" : `₹${price}`}</span><span>{course.duration || "Flexible duration"}</span><span>⭐ {course.rating ? Number(course.rating).toFixed(1) : "New"}</span></div>
        <h2>About this course</h2><p>{course.description || "No course description available."}</p>
        <h2>Course content</h2>
        {(course.modules || []).length ? course.modules.map((module, index) => (
          <div className="course-module" key={`${module.title}-${index}`}><strong>{module.title}</strong>{(module.lessons || []).map((lesson, lessonIndex) => <p key={`${lesson.title}-${lessonIndex}`}>{lesson.title}{lesson.isFree ? " - Free preview" : ""}</p>)}</div>
        )) : <p>Course modules will be available after enrollment.</p>}
        <div className="course-actions">
          <button onClick={async () => { await api.put(`/courses/wishlist/${course._id}`); setMessage("Added to wishlist."); }}>Add to Wishlist</button>
          <button onClick={async () => { await api.put(`/courses/cart/${course._id}`); setMessage("Added to cart."); }}>Add to Cart</button>
        </div>
        <div className="course-checkout">{price > 0 && <><input placeholder="Coupon code" value={couponCode} onChange={(event) => setCouponCode(event.target.value)} /><button type="button" onClick={async () => {
          try {
            const response = await api.post("/payments/coupon/validate", { code: couponCode, amount: price });
            setMessage(`Coupon applied. Pay ₹${response.data.data.total}`);
          } catch (err) { setMessage(err.response?.data?.message || "Coupon could not be applied."); }
        }}>Apply Coupon</button></>}<button type="button" disabled={purchasing} onClick={purchaseCourse}>{purchasing ? "Starting checkout..." : price === 0 ? "Enroll for free" : "Purchase Course"}</button></div>
        <h2>Reviews</h2>
        {reviews.length ? reviews.map((item) => <article className="course-review" key={item._id}><strong>{item.user?.name || "Learner"} - ⭐ {item.rating}</strong>{item.title && <h3>{item.title}</h3>}<p>{item.comment}</p></article>) : <p>No reviews yet.</p>}
        <form className="profile-form review-form" onSubmit={submitReview}>
          <section><h2>Write a review</h2><label>Rating<select value={review.rating} onChange={(event) => setReview({ ...review, rating: Number(event.target.value) })}>{[1,2,3,4,5].map((value) => <option key={value} value={value}>{value}</option>)}</select></label><label>Title<input value={review.title} onChange={(event) => setReview({ ...review, title: event.target.value })} /></label><label>Comment<textarea value={review.comment} onChange={(event) => setReview({ ...review, comment: event.target.value })} /></label><button className="primary-button" type="submit">Submit Review</button></section>
        </form>
        {message && <p className="success-alert">{message}</p>}
      </article>
    </main>
  );
}

function CertificateVerificationPage() {
  const [code, setCode] = useState("");
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const verify = async (event) => {
    event.preventDefault();
    setError("");
    setResult("");
    try {
      let certificate;
      let message;
      try {
        const response = await api.get(`/certificates/verify/${encodeURIComponent(code.trim())}`);
        certificate = response.data.data.certificate;
        message = `${certificate.title || "Certificate"} - ${certificate.recipient?.name || "Recipient"} at ${certificate.issuerName || "Issuer"} (Verified)`;
        if (response.data.data.revoked) message = "Certificate is revoked";
      } catch (_error) {
        const response = await api.get(`/internship-management/certificates/verify/${encodeURIComponent(code.trim())}`);
        certificate = response.data.data.certificate;
        message = `${certificate.internshipTitle} - ${certificate.intern?.name || "Intern"} at ${certificate.company?.name || "Company"} (Verified)`;
      }
      setResult(message);
    } catch (err) {
      setError(err.response?.data?.message || "Certificate could not be verified.");
    }
  };
  return (
    <main className="auth-page">
      <form className="auth-card" onSubmit={verify}>
        <span className="eyebrow">CERTIFICATE VERIFICATION</span>
        <h1>Verify internship certificate</h1>
        {error && <div className="alert">{error}</div>}
        {result && <div className="success-alert">{result}</div>}
        <input required placeholder="Verification code" value={code} onChange={(event) => setCode(event.target.value)} />
        <button className="primary-button" type="submit">Verify certificate</button>
      </form>
    </main>
  );
}

function Dashboard() {
  const user = JSON.parse(localStorage.getItem("career_hub_user") || "null");
  const userRole = user?.role;
  const [history, setHistory] = useState([]);
  const [applications, setApplications] = useState([]);
  const [internTasks, setInternTasks] = useState([]);
  const [certificates, setCertificates] = useState([]);
  const [savedJobs, setSavedJobs] = useState([]);
  const [savedInternships, setSavedInternships] = useState([]);
  const [interviews, setInterviews] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [courseWishlist, setCourseWishlist] = useState([]);
  const [courseCart, setCourseCart] = useState([]);
  const [courseEnrollments, setCourseEnrollments] = useState([]);
  const [courseCertificates, setCourseCertificates] = useState([]);
  const [paymentHistory, setPaymentHistory] = useState([]);
  const [refundRequests, setRefundRequests] = useState([]);
  const [profileStatus, setProfileStatus] = useState("Loading profile...");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!userRole) {
      setLoading(false);
      return;
    }
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const historyResponse = await api.get("/auth/login-history");
        setHistory(historyResponse.data.data.history || []);
        if (userRole === "candidate") {
          const profileResponse = await api.get("/profiles/candidate/me");
          setProfileStatus(profileResponse.data.data.profile.headline ? "Professional profile ready" : "Profile needs more details");
          const applicationsResponse = await api.get("/applications/my");
          setApplications(applicationsResponse.data.data.applications || []);
          const [tasksResponse, certificateResponse] = await Promise.allSettled([
            api.get("/internship-management/tasks"),
            api.get("/internship-management/certificates")
          ]);
          if (tasksResponse.status === "fulfilled") setInternTasks(tasksResponse.value.data.data.tasks || []);
          if (certificateResponse.status === "fulfilled") setCertificates(certificateResponse.value.data.data.certificates || []);
          const [savedResponse, interviewResponse, notificationResponse] = await Promise.allSettled([
            api.get("/profiles/candidate/saved"),
            api.get("/profiles/candidate/interviews"),
            api.get("/profiles/candidate/notifications")
          ]);
          if (savedResponse.status === "fulfilled") {
            setSavedJobs(savedResponse.value.data.data.jobs || []);
            setSavedInternships(savedResponse.value.data.data.internships || []);
          }
          if (interviewResponse.status === "fulfilled") setInterviews(interviewResponse.value.data.data.interviews || []);
          if (notificationResponse.status === "fulfilled") setNotifications(notificationResponse.value.data.data.notifications || []);
          const [courseWishlistResponse, courseCartResponse] = await Promise.allSettled([
            api.get("/courses/wishlist"),
            api.get("/courses/cart")
          ]);
          if (courseWishlistResponse.status === "fulfilled") setCourseWishlist(courseWishlistResponse.value.data.data.courses || []);
          if (courseCartResponse.status === "fulfilled") setCourseCart(courseCartResponse.value.data.data.courses || []);
          try {
            const enrollmentResponse = await api.get("/courses/my/enrollments");
            setCourseEnrollments(enrollmentResponse.data.data.enrollments || []);
          } catch (_error) {}
          try {
            const certificateResponse = await api.get("/certificates/mine");
            setCourseCertificates(certificateResponse.data.data.certificates || []);
          } catch (_error) {}
          try {
            const [historyResponse, refundResponse] = await Promise.all([
              api.get("/payments/history"),
              api.get("/payments/refunds/mine")
            ]);
            setPaymentHistory(historyResponse.data.data.payments || []);
            setRefundRequests(refundResponse.data.data.refunds || []);
          } catch (_error) {}
        } else if (["company_owner", "company_manager"].includes(userRole)) {
          const companyResponse = await api.get("/profiles/company/me");
          setProfileStatus(companyResponse.data.data.company.status === "approved" ? "Company approved" : "Company awaiting approval");
        } else {
          setProfileStatus("Account active");
        }
      } catch (err) {
        setError(err.response?.data?.message || "Dashboard data could not be loaded.");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [userRole]);

  if (!user) return <Navigate to="/login" />;
  if (user.role === "super_admin") return <AdminDashboard />;
  if (["company_owner", "company_manager"].includes(user.role)) return <CompanyPanel />;
  if (user.role === "instructor") return <InstructorDashboard />;

  const labels = {
    candidate: "Candidate",
    company_owner: "Company Owner",
    company_manager: "Company Manager / HR",
    instructor: "Instructor",
    super_admin: "Super Admin"
  };
  const profileLink = user.role === "candidate"
    ? "/profile/candidate"
    : ["company_owner", "company_manager"].includes(user.role)
      ? "/profile/company"
      : null;

  return (
    <main className="dashboard">
      <aside className="dash-sidebar">
        <Link className="dash-brand" to="/"><span className="brand-mark">SH</span></Link>
        <Link className="active" to={`/dashboard/${user.role}`}>Overview</Link>
        {profileLink && <Link to={profileLink}>Profile</Link>}
        <Link to="/communication">Messages & Support</Link>
        {user.role === "candidate" && <Link to="/career-intelligence">Career Intelligence</Link>}
        <Link to="/login" onClick={() => { localStorage.removeItem("career_hub_token"); localStorage.removeItem("career_hub_refresh"); localStorage.removeItem("career_hub_user"); }}>Logout</Link>
      </aside>
      <section className="dash-content">
        <div className="dash-header"><div><span>{labels[user.role]} Dashboard</span><h1>Welcome, {user.name}</h1></div><div className="avatar">{user.name?.charAt(0)}</div></div>
        {loading ? <LoadingSpinner label="Loading dashboard data..." /> : error ? <ErrorState message={error} /> : (
          <>
            <div className="stat-grid">
              <div><span>Account</span><strong>{profileStatus}</strong><small>Current profile status</small></div>
              <div><span>Login sessions</span><strong>{history.length}</strong><small>Recent authenticated sessions</small></div>
              <div><span>Email</span><strong>{user.emailVerified ? "Verified" : "Pending"}</strong><small>Verification status</small></div>
              {profileLink && <Link className="dashboard-link-card" to={profileLink}><span>Manage</span><strong>Profile</strong><small>Open editable profile</small></Link>}
            </div>
            <div className="dash-grid">
              <article className="activity-card"><h3>Recent Login History</h3>
                {history.length === 0 ? <p>No login sessions recorded.</p> : history.slice(0, 10).map((item, index) => (
                  <div key={`${item.at}-${index}`}><span>{index + 1}</span><p>{item.ip || "Unknown IP"}<small>{item.at ? new Date(item.at).toLocaleString() : "Time unavailable"}</small></p></div>
                ))}
              </article>
              {userRole === "candidate" && <article className="activity-card"><h3>Application History</h3>
                {applications.length === 0 ? <p>No applications submitted.</p> : applications.map((application) => (
                  <div key={application._id}>
                    <span>{application.status === "Selected" ? "✓" : "•"}</span>
                    <p>{application.listing?.title || "Job application"}
                      <small>{application.status} · {new Date(application.createdAt).toLocaleDateString()}</small>
                      {application.listingType === "internship" && <small>
                        Intern status: {application.internStatus || "Not Started"}
                        {application.internshipStartDate && ` · Start: ${new Date(application.internshipStartDate).toLocaleDateString()}`}
                        {application.internshipEndDate && ` · End: ${new Date(application.internshipEndDate).toLocaleDateString()}`}
                      </small>}
                      {application.offerLetter && <button type="button" onClick={async () => {
                        const response = await api.get(`/applications/${application._id}/offer`, { responseType: "blob" });
                        const url = window.URL.createObjectURL(response.data);
                        window.open(url, "_blank");
                        setTimeout(() => window.URL.revokeObjectURL(url), 1000);
                      }}>View offer letter</button>}
                    </p>
                  </div>
                ))}
              </article>}
              {userRole === "candidate" && <article className="activity-card"><h3>Internship Tasks</h3>
                {internTasks.length === 0 ? <p>No internship tasks assigned.</p> : internTasks.map((task) => (
                  <div key={task._id}>
                    <span>{task.status === "Approved" ? "✓" : "•"}</span>
                    <p>{task.title}<small>{task.status}{task.dueDate ? ` · Due ${new Date(task.dueDate).toLocaleDateString()}` : ""}</small></p>
                    <form onSubmit={async (event) => {
                      event.preventDefault();
                      const form = new FormData(event.currentTarget);
                      await api.post(`/internship-management/tasks/${task._id}/submit`, form);
                      const response = await api.get("/internship-management/tasks");
                      setInternTasks(response.data.data.tasks || []);
                    }}>
                      <input name="submissionNote" placeholder="Submission note" />
                      <input name="projectFiles" type="file" multiple accept=".pdf,.zip,.txt,.doc,.docx,.jpg,.jpeg,.png" />
                      <button type="submit">Submit</button>
                    </form>
                  </div>
                ))}
              </article>}
              {userRole === "candidate" && <article className="activity-card"><h3>Internship Certificates</h3>
                {certificates.length === 0 ? <p>No certificates issued yet.</p> : certificates.map((certificate) => (
                  <div key={certificate._id}><span>★</span><p>{certificate.internshipTitle}<small>Certificate: {certificate.certificateNumber}</small><small>Verification: {certificate.verificationCode}</small></p></div>
                ))}
              </article>}
              {userRole === "candidate" && <article className="activity-card"><h3>Saved Jobs</h3>
                {savedJobs.length === 0 ? <p>No saved jobs.</p> : savedJobs.map((job) => (
                  <div key={job._id}><span>★</span><p>{job.title}<small>{job.location || "Location flexible"}</small><button type="button" onClick={async () => {
                    await api.delete(`/profiles/candidate/saved/job/${job._id}`);
                    setSavedJobs((items) => items.filter((item) => item._id !== job._id));
                  }}>Remove</button></p></div>
                ))}
              </article>}
              {userRole === "candidate" && <article className="activity-card"><h3>Saved Internships</h3>
                {savedInternships.length === 0 ? <p>No saved internships.</p> : savedInternships.map((internship) => (
                  <div key={internship._id}><span>★</span><p>{internship.title}<small>{internship.workMode || "Work mode flexible"}</small><button type="button" onClick={async () => {
                    await api.delete(`/profiles/candidate/saved/internship/${internship._id}`);
                    setSavedInternships((items) => items.filter((item) => item._id !== internship._id));
                  }}>Remove</button></p></div>
                ))}
              </article>}
              {userRole === "candidate" && <article className="activity-card"><h3>Interview Schedule</h3>
                {interviews.length === 0 ? <p>No interviews scheduled.</p> : interviews.map((interview) => (
                  <div key={interview.applicationId}><span>📅</span><p>{interview.title || "Interview"}<small>{interview.company || "Company"} · {interview.date ? new Date(interview.date).toLocaleString() : "Date pending"}</small>{interview.location && <small>{interview.location}</small>}</p></div>
                ))}
              </article>}
              {userRole === "candidate" && <article className="activity-card"><h3>Notifications</h3>
                {notifications.length === 0 ? <p>No notifications.</p> : notifications.map((notification) => (
                  <div key={notification._id}><span>{notification.read ? "•" : "!"}</span><p>{notification.title || "Notification"}<small>{notification.message}</small><button type="button" onClick={async () => {
                    await api.patch(`/profiles/candidate/notifications/${notification._id}/read`);
                    setNotifications((items) => items.map((item) => item._id === notification._id ? { ...item, read: true } : item));
                  }}>{notification.read ? "Read" : "Mark read"}</button></p></div>
                ))}
              </article>}
              {userRole === "candidate" && <article className="activity-card"><h3>Course Wishlist</h3>
                {courseWishlist.length === 0 ? <p>No courses in wishlist.</p> : courseWishlist.map((course) => (
                  <div key={course._id}><span>♥</span><p>{course.title}<small>₹{course.discountedPrice ?? course.price}</small><button type="button" onClick={async () => {
                    await api.delete(`/courses/wishlist/${course._id}`);
                    setCourseWishlist((items) => items.filter((item) => item._id !== course._id));
                  }}>Remove</button></p></div>
                ))}
              </article>}
              {userRole === "candidate" && <article className="activity-card"><h3>Shopping Cart</h3>
                {courseCart.length === 0 ? <p>Cart is empty.</p> : courseCart.map((course) => (
                  <div key={course._id}><span>🛒</span><p>{course.title}<small>₹{course.discountedPrice ?? course.price}</small><button type="button" onClick={async () => {
                    await api.delete(`/courses/cart/${course._id}`);
                    setCourseCart((items) => items.filter((item) => item._id !== course._id));
                  }}>Remove</button></p></div>
                ))}
              </article>}
              {userRole === "candidate" && <article className="activity-card"><h3>Continue Learning</h3>
                {courseEnrollments.length === 0 ? <p>No enrolled courses.</p> : courseEnrollments.map((enrollment) => (
                  <div key={enrollment._id}><span>{enrollment.progress >= 100 ? "✓" : "▶"}</span><p>{enrollment.course?.title || "Course"}<small>{enrollment.progress || 0}% complete{enrollment.completedAt ? " · Completed" : ""}</small>{enrollment.course && <Link to={`/learn/${enrollment.course._id}`}>Continue</Link>}</p></div>
                ))}
              </article>}
              {userRole === "candidate" && <article className="activity-card"><h3>Certificates</h3>
                {courseCertificates.length === 0 ? <p>No course certificates issued.</p> : courseCertificates.map((certificate) => (
                  <div key={certificate._id}><span>★</span><p>{certificate.title}<small>{certificate.certificateNumber} · {certificate.revoked ? "Revoked" : certificate.authorized ? "Authorized" : "Pending approval"}</small>{certificate.authorized && !certificate.revoked && <button type="button" onClick={async () => {
                    const response = await api.get(`/certificates/${certificate._id}/pdf`, { responseType: "blob" });
                    const url = window.URL.createObjectURL(response.data);
                    const link = document.createElement("a");
                    link.href = url;
                    link.download = `${certificate.certificateNumber}.pdf`;
                    link.click();
                    window.URL.revokeObjectURL(url);
                  }}>Download PDF</button>}</p></div>
                ))}
              </article>}
              {userRole === "candidate" && <article className="activity-card"><h3>Payment History</h3>
                {paymentHistory.length === 0 ? <p>No transactions.</p> : paymentHistory.map((payment) => (
                  <div key={payment._id}><span>{payment.status === "paid" ? "₹" : "!"}</span><p>₹{payment.amount}<small>{payment.status} · {new Date(payment.createdAt).toLocaleDateString()}</small>{payment.status === "paid" && <><button type="button" onClick={async () => {
                    const response = await api.get(`/payments/${payment._id}/invoice`);
                    const invoice = response.data.data.invoice;
                    alert(`Invoice ${invoice.invoiceNumber} - ₹${invoice.amount}`);
                  }}>View invoice</button><button type="button" onClick={async () => {
                    const reason = window.prompt("Refund reason");
                    if (!reason) return;
                    await api.post(`/payments/${payment._id}/refund-request`, { reason });
                    const response = await api.get("/payments/refunds/mine");
                    setRefundRequests(response.data.data.refunds || []);
                  }}>Request refund</button></>}</p></div>
                ))}
              </article>}
              {userRole === "candidate" && <article className="activity-card"><h3>Refund Requests</h3>
                {refundRequests.length === 0 ? <p>No refund requests.</p> : refundRequests.map((refund) => (
                  <div key={refund._id}><span>↩</span><p>{refund.reason}<small>{refund.status}</small></p></div>
                ))}
              </article>}
            </div>
          </>
        )}
      </section>
    </main>
  );
}

function DashboardRedirect() {
  const user = JSON.parse(localStorage.getItem("career_hub_user") || "null");
  return user ? <Navigate to={`/dashboard/${user.role}`} replace /> : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<><Navbar/><Home/><Footer/></>} />
        <Route path="/jobs" element={<><Navbar/><JobsPage/><Footer/></>} />
        <Route path="/jobs/:id" element={<><Navbar/><JobDetailsPage/><Footer/></>} />
        <Route path="/internships" element={<><Navbar/><InternshipsPage/><Footer/></>} />
        <Route path="/internships/:id" element={<><Navbar/><InternshipDetailsPage/><Footer/></>} />
        <Route path="/courses" element={<><Navbar/><CoursesPage/><Footer/></>} />
        <Route path="/courses/:id" element={<><Navbar/><CourseDetailsPage/><Footer/></>} />
        <Route path="/learn/:id" element={
          <ProtectedRoute allowedRoles={["candidate"]}><><Navbar/><LMSPage/><Footer/></></ProtectedRoute>
        } />
        <Route path="/companies" element={<><Navbar/><CompaniesPage/><Footer/></>} />
        <Route path="/companies/:id" element={<><Navbar/><CompanyPublicProfile/><Footer/></>} />
        <Route path="/verify-certificate" element={<><Navbar/><CertificateVerificationPage/><Footer/></>} />
        <Route path="/communication" element={
          <ProtectedRoute allowedRoles={["candidate","company_owner","company_manager","instructor","super_admin"]}><><Navbar/><CommunicationPage/><Footer/></></ProtectedRoute>
        } />
        <Route path="/career-intelligence" element={
          <ProtectedRoute allowedRoles={["candidate"]}><><Navbar/><CareerIntelligencePage/><Footer/></></ProtectedRoute>
        } />
        <Route path="/login" element={<><Navbar/><LoginPage/><Footer/></>} />
        <Route path="/register" element={<Navigate to="/register/candidate" replace />} />
        <Route path="/register/candidate" element={<><Navbar/><RegistrationPage accountType="candidate"/><Footer/></>} />
        <Route path="/register/company" element={<><Navbar/><RegistrationPage accountType="company"/><Footer/></>} />
        <Route path="/register/instructor" element={<><Navbar/><RegistrationPage accountType="instructor"/><Footer/></>} />
        <Route path="/forgot-password" element={<><Navbar/><ForgotPasswordPage/><Footer/></>} />
        <Route path="/reset-password/:token" element={<><Navbar/><ResetPasswordPage/><Footer/></>} />
        <Route path="/verify-email/:token" element={<><Navbar/><VerifyEmailPage/><Footer/></>} />
        <Route path="/dashboard" element={<DashboardRedirect />} />
        <Route path="/dashboard/:role" element={
          <ProtectedRoute allowedRoles={["candidate","company_owner","company_manager","instructor","super_admin"]}><Dashboard /></ProtectedRoute>
        } />
        <Route path="/profile/candidate" element={
          <ProtectedRoute allowedRoles={["candidate"]}><><Navbar/><CandidateProfilePage/><Footer/></></ProtectedRoute>
        } />
        <Route path="/profile/company" element={
          <ProtectedRoute allowedRoles={["company_owner","company_manager"]}><><Navbar/><CompanyProfilePage/><Footer/></></ProtectedRoute>
        } />
        <Route path="/about" element={<><Navbar/><AboutPage/><Footer/></>} />
        <Route path="/contact" element={<><Navbar/><ContactPage/><Footer/></>} />
        <Route path="/privacy-policy" element={<><Navbar/><PrivacyPage/><Footer/></>} />
        <Route path="/terms" element={<><Navbar/><TermsPage/><Footer/></>} />
        <Route path="*" element={<><Navbar/><PageNotFound/><Footer/></>} />
      </Routes>
    </BrowserRouter>
  );
}
