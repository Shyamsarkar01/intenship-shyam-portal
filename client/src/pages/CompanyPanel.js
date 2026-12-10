import React, { useCallback, useEffect, useState } from "react";
import api from "../services/api";
import LoadingSpinner from "../components/LoadingSpinner";
import ErrorState from "../components/ErrorState";
import { CourseAuthoring } from "./InstructorDashboard";

const TABS = ["Overview", "Managers", "Jobs", "Internships", "Applications", "Intern Management", "Courses", "Plans & Promotion"];

export default function CompanyPanel() {
  const user = JSON.parse(localStorage.getItem("career_hub_user") || "null");
  const canManageCourses = user?.role === "company_owner" || (user?.managerPermissions || []).includes("manage_courses");
  const visibleTabs = TABS.filter((item) => item !== "Courses" || canManageCourses);
  const [tab, setTab] = useState("Overview");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [managerForm, setManagerForm] = useState({ name: "", email: "", phone: "", password: "", permissions: ["manage_profile"] });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data: response } = await api.get("/company/dashboard");
      setData(response.data);
    } catch (err) {
      setError(err.response?.data?.message || "Company dashboard could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const createManager = async (event) => {
    event.preventDefault();
    try {
      await api.post("/company/managers", managerForm);
      setManagerForm({ name: "", email: "", phone: "", password: "", permissions: ["manage_profile"] });
      await load();
    } catch (err) {
      setError(err.response?.data?.message || "Manager could not be created.");
    }
  };

  const updateManager = async (id, changes) => {
    await api.patch(`/company/managers/${id}`, changes);
    await load();
  };

  const removeManager = async (id) => {
    await api.delete(`/company/managers/${id}`);
    await load();
  };

  const assignJob = async (type, id, assignedTo) => {
    await api.patch(`/company/assignments/${type}/${id}`, { assignedTo: assignedTo || null });
    await load();
  };

  const assignApplication = async (id, assignedTo) => {
    await api.patch(`/company/applications/${id}/assign`, { assignedTo: assignedTo || null });
    await load();
  };

  return (
    <main className="company-panel">
      <aside className="company-panel-sidebar">
        <span className="company-panel-brand">{data?.company?.name || "Company Panel"}</span>
        {visibleTabs.map((item) => (
          <button key={item} className={tab === item ? "active" : ""} onClick={() => setTab(item)}>{item}</button>
        ))}
      </aside>
      <section className="company-panel-content">
        <header className="company-panel-header"><div><span>{user?.role === "company_owner" ? "OWNER" : "MANAGER"} PANEL</span><h1>{tab}</h1></div><button onClick={load}>Refresh</button></header>
        {loading ? <LoadingSpinner label="Loading company data..." /> : error ? <ErrorState message={error} onRetry={load} /> : (
          <>
            {tab === "Overview" && <Overview data={data} />}
            {tab === "Managers" && user?.role === "company_owner" && (
              <div className="manager-layout">
                <form className="manager-form" onSubmit={createManager}>
                  <h2>Create HR manager</h2>
                  <input required placeholder="Full name" value={managerForm.name} onChange={(event) => setManagerForm({ ...managerForm, name: event.target.value })} />
                  <input required type="email" placeholder="Email" value={managerForm.email} onChange={(event) => setManagerForm({ ...managerForm, email: event.target.value })} />
                  <input placeholder="Phone" value={managerForm.phone} onChange={(event) => setManagerForm({ ...managerForm, phone: event.target.value })} />
                  <input required type="password" minLength="8" placeholder="Temporary password" value={managerForm.password} onChange={(event) => setManagerForm({ ...managerForm, password: event.target.value })} />
                  <fieldset>
                    <legend>Permissions</legend>
                    {["manage_profile", "manage_jobs", "manage_internships", "manage_applications", "manage_courses"].map((permission) => (
                      <label key={permission}><input type="checkbox" checked={managerForm.permissions.includes(permission)} onChange={(event) => setManagerForm({
                        ...managerForm,
                        permissions: event.target.checked
                          ? [...managerForm.permissions, permission]
                          : managerForm.permissions.filter((item) => item !== permission)
                      })} /> {permission.replaceAll("_", " ")}</label>
                    ))}
                  </fieldset>
                  <button type="submit">Create manager</button>
                </form>
                <ManagerTable managers={data?.managers || []} onUpdate={updateManager} onRemove={removeManager} />
              </div>
            )}
            {tab === "Jobs" && <JobManager jobs={data?.jobs || []} managers={data?.managers || []} onAssign={assignJob} onChanged={load} />}
            {tab === "Internships" && <InternshipManager internships={data?.internships || []} managers={data?.managers || []} onAssign={assignJob} onChanged={load} />}
            {tab === "Applications" && <ApplicationTable applications={data?.applications || []} managers={data?.managers || []} onAssign={assignApplication} onChanged={load} />}
            {tab === "Intern Management" && <InternManagement applications={data?.applications?.filter((application) => application.listingType === "internship") || []} />}
            {tab === "Courses" && canManageCourses && <CompanyCourseManager />}
            {tab === "Plans & Promotion" && <MonetizationPanel jobs={data?.jobs || []} internships={data?.internships || []} />}
          </>
        )}
      </section>
    </main>
  );
}

function CompanyCourseManager() {
  const [courses, setCourses] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");
  const load = React.useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await api.get("/courses/instructor/mine");
      setCourses(response.data.data.courses || []);
    } catch (err) {
      setError(err.response?.data?.message || "Company courses could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);
  React.useEffect(() => { load(); }, [load]);
  if (loading) return <LoadingSpinner label="Loading company courses..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  return <CourseAuthoring courses={courses} onChanged={load} />;
}

function Overview({ data }) {
  const analytics = data?.analytics || {};
  return (
    <><div className="company-stat-grid">
      {[
        ["Managers", analytics.managers], ["Active managers", analytics.activeManagers],
        ["Jobs", analytics.totalJobs], ["Internships", analytics.totalInternships],
        ["Applications", analytics.applications], ["Shortlisted", analytics.shortlisted],
        ["Selected", analytics.selected]
      ].map(([label, value]) => <article key={label}><span>{label}</span><strong>{value ?? 0}</strong></article>)}
    </div><div className="company-activity"><h2>Recent login and management activity</h2>{(data?.recentActivity || []).length ? data.recentActivity.slice(0, 10).map((log) => <p key={log._id}>{log.action} - {new Date(log.createdAt).toLocaleString()}</p>) : <p>No management activity recorded.</p>}</div></>
  );
}

function MonetizationPanel({ jobs, internships }) {
  const [plans, setPlans] = useState({});
  const [subscription, setSubscription] = useState(null);
  const [selectedPlan, setSelectedPlan] = useState("basic");
  const [billingCycle, setBillingCycle] = useState("monthly");
  const [listingType, setListingType] = useState("job");
  const [listingId, setListingId] = useState("");
  const [message, setMessage] = useState("");
  useEffect(() => {
    Promise.all([api.get("/revenue/plans"), api.get("/revenue/subscriptions/mine")])
      .then(([planResponse, subscriptionResponse]) => {
        setPlans(planResponse.data.data.plans || {});
        setSubscription(subscriptionResponse.data.data.subscription);
      });
  }, []);
  const subscribe = async () => {
    try {
      const response = await api.post("/revenue/subscriptions/subscribe", { plan: selectedPlan, billingCycle });
      setMessage(response.data.data.free ? "Free plan activated." : "Subscription checkout created.");
      if (response.data.data.subscription) setSubscription(response.data.data.subscription);
    } catch (err) { setMessage(err.response?.data?.message || "Subscription could not be created."); }
  };
  const promote = async () => {
    if (!listingId) {
      setMessage("Select a listing to promote.");
      return;
    }
    try {
      await api.post(`/revenue/promotions/${listingType}/${listingId}`, { days: 7 });
      setMessage("Featured promotion checkout created.");
    } catch (err) { setMessage(err.response?.data?.message || "Promotion could not be created."); }
  };
  return <div className="manager-layout"><div className="manager-form"><h2>Company subscription</h2>{message && <div className="success-alert">{message}</div>}<p>Current: <strong>{subscription?.plan || "free"} ({subscription?.billingCycle || "monthly"})</strong></p><select value={selectedPlan} onChange={(event) => setSelectedPlan(event.target.value)}><option value="free">Free</option><option value="basic">Basic</option><option value="premium">Premium</option></select><select value={billingCycle} onChange={(event) => setBillingCycle(event.target.value)}><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select>{plans[selectedPlan] && <p>Price: ₹{plans[selectedPlan][billingCycle] || 0}</p>}<button type="button" onClick={subscribe}>Choose plan</button></div><div className="manager-form"><h2>Featured promotion</h2><select value={listingType} onChange={(event) => { setListingType(event.target.value); setListingId(""); }}><option value="job">Job</option><option value="internship">Internship</option></select><select value={listingId} onChange={(event) => setListingId(event.target.value)}><option value="">Select listing</option>{(listingType === "job" ? jobs : internships).map((item) => <option key={item._id} value={item._id}>{item.title}</option>)}</select><button type="button" onClick={promote}>Feature for 7 days</button></div></div>;
}

function ManagerTable({ managers, onUpdate, onRemove }) {
  const permissions = ["manage_profile", "manage_jobs", "manage_internships", "manage_applications", "manage_courses"];
  return <div className="company-table-wrap"><table className="company-table"><thead><tr><th>Name</th><th>Email</th><th>Status</th><th>Permissions</th><th>Actions</th></tr></thead><tbody>{managers.map((manager) => <tr key={manager._id}><td>{manager.name}</td><td>{manager.email}</td><td><span className={`status-pill ${manager.status}`}>{manager.status}</span></td><td><select value={manager.managerPermissions?.[0] || ""} onChange={(event) => onUpdate(manager._id, { permissions: event.target.value ? [event.target.value] : [] })}><option value="">No permission</option>{permissions.map((permission) => <option key={permission} value={permission}>{permission.replaceAll("_", " ")}</option>)}</select></td><td><button onClick={() => onUpdate(manager._id, { status: manager.status === "blocked" ? "active" : "blocked" })}>{manager.status === "blocked" ? "Activate" : "Block"}</button><button className="danger" onClick={() => onRemove(manager._id)}>Remove</button></td></tr>)}</tbody></table></div>;
}

function JobManager({ jobs, managers, onAssign, onChanged }) {
  const empty = {
    title: "", category: "", skills: "", location: "", jobType: "Full-time",
    salary: "", experience: "", qualification: "", description: "",
    deadline: "", vacancies: 1
  };
  const [form, setForm] = React.useState(empty);
  const [editingId, setEditingId] = React.useState(null);
  const [message, setMessage] = React.useState("");

  const save = async (event) => {
    event.preventDefault();
    const payload = {
      ...form,
      skills: form.skills.split(",").map((item) => item.trim()).filter(Boolean),
      vacancies: Number(form.vacancies)
    };
    try {
      if (editingId) await api.patch(`/jobs/${editingId}`, payload);
      else await api.post("/jobs", payload);
      setForm(empty);
      setEditingId(null);
      setMessage("Job saved successfully.");
      await onChanged();
    } catch (err) {
      setMessage(err.response?.data?.message || "Job could not be saved.");
    }
  };

  const edit = (job) => {
    setEditingId(job._id);
    setForm({
      title: job.title || "", category: job.category || "",
      skills: (job.skills || []).join(", "), location: job.location || "",
      jobType: job.jobType || "Full-time", salary: job.salary || "",
      experience: job.experience || "", qualification: job.qualification || "",
      description: job.description || "",
      deadline: job.deadline ? new Date(job.deadline).toISOString().slice(0, 10) : "",
      vacancies: job.vacancies || 1
    });
  };

  const remove = async (id) => {
    await api.delete(`/jobs/${id}`);
    await onChanged();
  };

  return (
    <div className="job-manager-layout">
      {message && <div className="success-alert">{message}</div>}
      <form className="manager-form" onSubmit={save}>
        <h2>{editingId ? "Edit job vacancy" : "Create job vacancy"}</h2>
        <input required placeholder="Job title" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
        <input placeholder="Category" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} />
        <input placeholder="Skills (comma separated)" value={form.skills} onChange={(event) => setForm({ ...form, skills: event.target.value })} />
        <input placeholder="Location" value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} />
        <select value={form.jobType} onChange={(event) => setForm({ ...form, jobType: event.target.value })}>{["Full-time", "Part-time", "Remote", "Hybrid", "Contract"].map((value) => <option key={value}>{value}</option>)}</select>
        <input placeholder="Salary" value={form.salary} onChange={(event) => setForm({ ...form, salary: event.target.value })} />
        <input placeholder="Experience" value={form.experience} onChange={(event) => setForm({ ...form, experience: event.target.value })} />
        <input placeholder="Qualification" value={form.qualification} onChange={(event) => setForm({ ...form, qualification: event.target.value })} />
        <textarea placeholder="Job description" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
        <label>Application deadline<input type="date" value={form.deadline} onChange={(event) => setForm({ ...form, deadline: event.target.value })} /></label>
        <input type="number" min="1" placeholder="Vacancies" value={form.vacancies} onChange={(event) => setForm({ ...form, vacancies: event.target.value })} />
        <button type="submit">{editingId ? "Update job" : "Create job"}</button>
      </form>
      <div className="company-table-wrap"><table className="company-table"><thead><tr><th>Job</th><th>Status</th><th>Deadline</th><th>Manager</th><th>Actions</th></tr></thead><tbody>{jobs.map((job) => <tr key={job._id}><td>{job.title}</td><td><span className={`status-pill ${job.status}`}>{job.status}</span></td><td>{job.deadline ? new Date(job.deadline).toLocaleDateString() : "-"}</td><td><select value={job.assignedTo?._id || ""} onChange={(event) => onAssign("jobs", job._id, event.target.value)}><option value="">Unassigned</option>{managers.filter((manager) => manager.status === "active").map((manager) => <option key={manager._id} value={manager._id}>{manager.name}</option>)}</select></td><td><button onClick={() => edit(job)}>Edit</button><button className="danger" onClick={() => remove(job._id)}>Delete</button></td></tr>)}</tbody></table></div>
    </div>
  );
}

function InternshipManager({ internships, managers, onAssign, onChanged }) {
  const empty = {
    title: "", durationDays: 30, stipend: "", workMode: "Remote",
    skills: "", startDate: "", endDate: "", location: "", deadline: "",
    certificate: false, description: ""
  };
  const [form, setForm] = React.useState(empty);
  const [editingId, setEditingId] = React.useState(null);
  const [message, setMessage] = React.useState("");
  const save = async (event) => {
    event.preventDefault();
    const payload = {
      ...form,
      durationDays: Number(form.durationDays),
      skills: form.skills.split(",").map((item) => item.trim()).filter(Boolean)
    };
    try {
      if (editingId) await api.patch(`/internships/${editingId}`, payload);
      else await api.post("/internships", payload);
      setForm(empty);
      setEditingId(null);
      setMessage("Internship saved.");
      await onChanged();
    } catch (err) {
      setMessage(err.response?.data?.message || "Internship could not be saved.");
    }
  };
  const remove = async (id) => {
    await api.delete(`/internships/${id}`);
    await onChanged();
  };
  const edit = (internship) => {
    setEditingId(internship._id);
    setForm({
      title: internship.title || "",
      durationDays: internship.durationDays || 30,
      stipend: internship.stipend || "",
      workMode: internship.workMode || "Remote",
      skills: (internship.skills || []).join(", "),
      startDate: internship.startDate ? new Date(internship.startDate).toISOString().slice(0, 10) : "",
      endDate: internship.endDate ? new Date(internship.endDate).toISOString().slice(0, 10) : "",
      location: internship.location || "",
      deadline: internship.deadline ? new Date(internship.deadline).toISOString().slice(0, 10) : "",
      certificate: Boolean(internship.certificate),
      description: internship.description || ""
    });
  };
  return (
    <div className="job-manager-layout">
      {message && <div className="success-alert">{message}</div>}
      <form className="manager-form" onSubmit={save}>
        <h2>{editingId ? "Edit internship" : "Create internship"}</h2>
        <input required placeholder="Internship title" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
        <select value={form.durationDays} onChange={(event) => setForm({ ...form, durationDays: event.target.value })}>{[30,45,60,90,120].map((days) => <option key={days} value={days}>{days} days</option>)}</select>
        <input placeholder="Stipend" value={form.stipend} onChange={(event) => setForm({ ...form, stipend: event.target.value })} />
        <select value={form.workMode} onChange={(event) => setForm({ ...form, workMode: event.target.value })}><option>Remote</option><option>On-site</option><option>Hybrid</option></select>
        <input placeholder="Skills (comma separated)" value={form.skills} onChange={(event) => setForm({ ...form, skills: event.target.value })} />
        <input placeholder="Location" value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} />
        <label>Start date<input type="date" value={form.startDate} onChange={(event) => setForm({ ...form, startDate: event.target.value })} /></label>
        <label>End date<input type="date" value={form.endDate} onChange={(event) => setForm({ ...form, endDate: event.target.value })} /></label>
        <label>Application deadline<input type="date" value={form.deadline} onChange={(event) => setForm({ ...form, deadline: event.target.value })} /></label>
        <label><input type="checkbox" checked={form.certificate} onChange={(event) => setForm({ ...form, certificate: event.target.checked })} /> Certificate offered</label>
        <textarea placeholder="Internship description" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
        <button type="submit">{editingId ? "Update internship" : "Create internship"}</button>
      </form>
      <div className="company-table-wrap"><table className="company-table"><thead><tr><th>Internship</th><th>Duration</th><th>Status</th><th>Dates</th><th>Actions</th></tr></thead><tbody>{internships.map((internship) => <tr key={internship._id}><td>{internship.title}</td><td>{internship.durationDays} days</td><td><span className={`status-pill ${internship.status}`}>{internship.status}</span></td><td>{internship.startDate ? new Date(internship.startDate).toLocaleDateString() : "-"}{internship.endDate ? ` - ${new Date(internship.endDate).toLocaleDateString()}` : ""}</td><td><button onClick={() => edit(internship)}>Edit</button><button className="danger" onClick={() => remove(internship._id)}>Delete</button></td></tr>)}</tbody></table></div>
    </div>
  );
}

function InternManagement({ applications }) {
  const [selectedApplication, setSelectedApplication] = React.useState(applications[0]?._id || "");
  const [tasks, setTasks] = React.useState([]);
  const [attendance, setAttendance] = React.useState([]);
  const [evaluations, setEvaluations] = React.useState([]);
  const [taskForm, setTaskForm] = React.useState({ title: "", description: "", dueDate: "" });
  const [attendanceForm, setAttendanceForm] = React.useState({ date: "", status: "Present", note: "" });
  const [evaluationForm, setEvaluationForm] = React.useState({ technical: 3, communication: 3, punctuality: 3, teamwork: 3, overall: 3, feedback: "" });
  const [message, setMessage] = React.useState("");

  const load = React.useCallback(async (applicationId = selectedApplication) => {
    if (!applicationId) return;
    const [taskResponse, attendanceResponse, evaluationResponse] = await Promise.all([
      api.get(`/internship-management/tasks?applicationId=${applicationId}`),
      api.get(`/internship-management/attendance?applicationId=${applicationId}`),
      api.get(`/internship-management/evaluation?applicationId=${applicationId}`)
    ]);
    setTasks(taskResponse.data.data.tasks || []);
    setAttendance(attendanceResponse.data.data.attendance || []);
    setEvaluations(evaluationResponse.data.data.evaluations || []);
  }, [selectedApplication]);

  React.useEffect(() => { load(selectedApplication); }, [selectedApplication, load]);

  const assignTask = async (event) => {
    event.preventDefault();
    try {
      await api.post("/internship-management/tasks", { applicationId: selectedApplication, ...taskForm });
      setTaskForm({ title: "", description: "", dueDate: "" });
      setMessage("Task assigned.");
      await load();
    } catch (err) { setMessage(err.response?.data?.message || "Task could not be assigned."); }
  };
  const markAttendance = async (event) => {
    event.preventEvent?.();
    event.preventDefault();
    await api.put("/internship-management/attendance", { applicationId: selectedApplication, ...attendanceForm });
    await load();
  };
  const saveEvaluation = async (event) => {
    event.preventDefault();
    await api.put("/internship-management/evaluation", { applicationId: selectedApplication, ...evaluationForm });
    setMessage("Evaluation saved.");
    await load();
  };
  return (
    <div className="intern-management">
      {message && <div className="success-alert">{message}</div>}
      <label>Selected intern<select value={selectedApplication} onChange={(event) => setSelectedApplication(event.target.value)}><option value="">Select intern</option>{applications.map((application) => <option key={application._id} value={application._id}>{application.candidate?.name || "Intern"} - {application.listing?.title || "Internship"}</option>)}</select></label>
      <div className="intern-management-grid">
        <form className="manager-form" onSubmit={assignTask}>
          <h2>Assign task</h2>
          <input required placeholder="Task title" value={taskForm.title} onChange={(event) => setTaskForm({ ...taskForm, title: event.target.value })} />
          <textarea placeholder="Task description" value={taskForm.description} onChange={(event) => setTaskForm({ ...taskForm, description: event.target.value })} />
          <input type="date" value={taskForm.dueDate} onChange={(event) => setTaskForm({ ...taskForm, dueDate: event.target.value })} />
          <button type="submit">Assign task</button>
        </form>
        <form className="manager-form" onSubmit={markAttendance}>
          <h2>Attendance</h2>
          <input required type="date" value={attendanceForm.date} onChange={(event) => setAttendanceForm({ ...attendanceForm, date: event.target.value })} />
          <select value={attendanceForm.status} onChange={(event) => setAttendanceForm({ ...attendanceForm, status: event.target.value })}>{["Present", "Absent", "Leave", "Half Day"].map((status) => <option key={status}>{status}</option>)}</select>
          <input placeholder="Note" value={attendanceForm.note} onChange={(event) => setAttendanceForm({ ...attendanceForm, note: event.target.value })} />
          <button type="submit">Mark attendance</button>
        </form>
        <form className="manager-form" onSubmit={saveEvaluation}>
          <h2>Performance evaluation</h2>
          {["technical", "communication", "punctuality", "teamwork", "overall"].map((field) => <label key={field}>{field}<input type="number" min="1" max="5" value={evaluationForm[field]} onChange={(event) => setEvaluationForm({ ...evaluationForm, [field]: Number(event.target.value) })} /></label>)}
          <textarea placeholder="Feedback" value={evaluationForm.feedback} onChange={(event) => setEvaluationForm({ ...evaluationForm, feedback: event.target.value })} />
          <button type="submit">Save evaluation</button>
        </form>
      </div>
      <div className="company-table-wrap"><h2>Tasks</h2><p>Submitted tasks are reviewed by the platform admin.</p><table className="company-table"><thead><tr><th>Title</th><th>Status</th><th>Submission</th><th>Due</th></tr></thead><tbody>{tasks.map((task) => <tr key={task._id}><td>{task.title}</td><td>{task.status}</td><td>{task.submissionNote || "-"}</td><td>{task.dueDate ? new Date(task.dueDate).toLocaleDateString() : "-"}</td></tr>)}</tbody></table></div>
      <div className="company-table-wrap"><h2>Attendance</h2><table className="company-table"><thead><tr><th>Date</th><th>Status</th><th>Note</th></tr></thead><tbody>{attendance.map((item) => <tr key={item._id}><td>{new Date(item.date).toLocaleDateString()}</td><td>{item.status}</td><td>{item.note || "-"}</td></tr>)}</tbody></table></div>
      <div className="company-table-wrap"><h2>Evaluations</h2>{evaluations.map((item) => <p key={item._id}>Technical {item.technical}, Communication {item.communication}, Punctuality {item.punctuality}, Teamwork {item.teamwork}, Overall {item.overall}</p>)}</div>
      <p>Internship certificates are issued after the full duration and admin approval of every assigned task.</p>
    </div>
  );
}

function ApplicationTable({ applications, managers, onAssign, onChanged }) {
  const statuses = ["Applied", "Under Review", "Shortlisted", "Interview Scheduled", "Selected", "Rejected"];
  const internStatuses = ["Not Started", "Ongoing", "Cancelled"];
  const updateStatus = async (application, status) => {
    await api.patch(`/applications/${application._id}/status`, { status });
    await onChanged();
  };
  const updateInternStatus = async (application, internStatus) => {
    await api.patch(`/applications/${application._id}/status`, { status: application.status, internStatus });
    await onChanged();
  };
  const uploadOffer = async (application, event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append("offerLetter", file);
    await api.post(`/applications/${application._id}/offer`, form);
  };
  return <div className="company-table-wrap"><table className="company-table"><thead><tr><th>Candidate</th><th>Listing</th><th>Status</th><th>Interview</th><th>Intern status</th><th>Assigned manager</th><th>Actions</th></tr></thead><tbody>{applications.map((application) => <tr key={application._id}><td>{application.candidate?.name || "-"}</td><td>{application.listing?.title || "-"}</td><td><select value={application.status} onChange={(event) => updateStatus(application, event.target.value)}>{statuses.map((status) => <option key={status}>{status}</option>)}</select></td><td>{application.interview?.date ? new Date(application.interview.date).toLocaleString() : "-"}</td><td>{application.listingType === "internship" ? <><select value={application.internStatus || "Not Started"} onChange={(event) => updateInternStatus(application, event.target.value)}>{internStatuses.map((status) => <option key={status}>{status}</option>)}</select><small>{application.internshipStartDate ? `${new Date(application.internshipStartDate).toLocaleDateString()} - ${application.internshipEndDate ? new Date(application.internshipEndDate).toLocaleDateString() : "duration not set"}` : "Dates begin when selected"}</small></> : "-"}</td><td><select value={application.assignedTo?._id || ""} onChange={(event) => onAssign(application._id, event.target.value)}><option value="">Unassigned</option>{managers.filter((manager) => manager.status === "active").map((manager) => <option key={manager._id} value={manager._id}>{manager.name}</option>)}</select></td><td>{application.status === "Selected" && <label className="upload-button">Offer PDF<input type="file" accept=".pdf" onChange={(event) => uploadOffer(application, event)} /></label>}</td></tr>)}</tbody></table></div>;
}
