import React, { useCallback, useEffect, useState } from "react";
import api from "../services/api";
import LoadingSpinner from "../components/LoadingSpinner";
import ErrorState from "../components/ErrorState";

const TABS = [
  "Overview", "Users", "Companies", "Managers", "Candidates", "Instructors",
  "Job approvals", "Internship approvals", "Course approvals",
  "Intern tasks", "Payments", "Refunds", "Revenue", "Payouts", "Reports", "Certificates", "Website settings", "Audit logs"
];

export default function AdminDashboard() {
  const [tab, setTab] = useState("Overview");
  const [data, setData] = useState(null);
  const [loadedTab, setLoadedTab] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [settings, setSettings] = useState({ siteName: "SHREE SHYAM CAREER HUB", maintenanceMode: false });

  const load = useCallback(async (selectedTab = tab) => {
    setLoading(true);
    setError("");
    try {
      let response;
      switch (selectedTab) {
        case "Users": response = await api.get("/admin/users?limit=100"); break;
        case "Companies": response = await api.get("/admin/companies"); break;
        case "Managers": response = await api.get("/admin/users?role=company_manager&limit=100"); break;
        case "Candidates": response = await api.get("/admin/users?role=candidate&limit=100"); break;
        case "Instructors": response = await api.get("/admin/users?role=instructor&limit=100"); break;
        case "Job approvals": response = await api.get("/admin/approvals/jobs"); break;
        case "Internship approvals": response = await api.get("/admin/approvals/internships"); break;
        case "Course approvals": response = await api.get("/admin/approvals/courses"); break;
        case "Intern tasks": {
          const [taskResponse, applicationResponse] = await Promise.all([
            api.get("/internship-management/tasks"),
            api.get("/applications/company?listingType=internship")
          ]);
          response = {
            data: {
              data: {
                tasks: taskResponse.data.data.tasks,
                applications: applicationResponse.data.data.applications
              }
            }
          };
          break;
        }
        case "Payments": response = await api.get("/admin/payments"); break;
        case "Reports": response = await api.get("/admin/reports"); break;
        case "Revenue": response = await api.get("/revenue/revenue/admin"); break;
        case "Payouts": response = await api.get("/revenue/payouts/admin"); break;
        case "Certificates": response = await api.get("/certificates/mine"); break;
        case "Website settings":
          response = await api.get("/admin/settings");
          setSettings(Object.fromEntries((response.data.data.settings || []).map((item) => [item.key, item.value])));
          break;
        case "Audit logs": response = await api.get("/admin/audit-logs"); break;
        default: response = await api.get("/admin/stats"); break;
      }
      setData(response.data.data);
      setLoadedTab(selectedTab);
    } catch (err) {
      setError(err.response?.data?.message || "Admin data could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => { load(tab); }, [tab, load]);

  const updateUserStatus = async (id, status) => {
    await api.patch(`/admin/users/${id}/status`, { status });
    await load(tab);
  };

  const updateApproval = async (type, id, status) => {
    await api.patch(`/admin/${type}/${id}/status`, { status });
    await load(tab);
  };

  const saveSettings = async (event) => {
    event.preventDefault();
    await api.put("/admin/settings", { settings });
    await load("Website settings");
  };

  return (
    <main className="admin-shell">
      <aside className="admin-sidebar">
        <span className="admin-brand">CAREER HUB ADMIN</span>
        {TABS.map((item) => (
          <button key={item} className={tab === item ? "active" : ""} onClick={() => setTab(item)}>{item}</button>
        ))}
      </aside>
      <section className="admin-content">
        <header className="admin-header">
          <div><span>SUPER ADMIN</span><h1>{tab}</h1></div>
          <button onClick={() => load(tab)}>Refresh</button>
        </header>
        {loading ? <LoadingSpinner label={`Loading ${tab.toLowerCase()}...`} /> : error ? <ErrorState message={error} onRetry={() => load(tab)} /> : loadedTab !== tab ? <LoadingSpinner label={`Loading ${tab.toLowerCase()}...`} /> : (
          <>
            {tab === "Overview" && <Overview data={data} />}
            {["Users", "Managers", "Candidates", "Instructors"].includes(tab) && (
              <UserTable
                users={data?.users || []}
                showRole={tab === "Users"}
                onStatus={updateUserStatus}
              />
            )}
            {tab === "Companies" && <CompanyTable companies={data?.companies || []} onStatus={(id, status) => updateApproval("companies", id, status)} />}
            {["Job approvals", "Internship approvals", "Course approvals"].includes(tab) && (
              <ApprovalTable
                records={data?.records || []}
                type={tab === "Job approvals" ? "jobs" : tab === "Internship approvals" ? "internships" : "courses"}
                onStatus={updateApproval}
              />
            )}
            {tab === "Intern tasks" && (
              <InternTaskReviewTable
                tasks={data?.tasks || []}
                applications={data?.applications || []}
                onAssigned={() => load("Intern tasks")}
                onReview={async (task, status) => {
                  await api.patch(`/internship-management/tasks/${task._id}/review`, { status });
                  await load("Intern tasks");
                }}
              />
            )}
            {tab === "Payments" && <><PaymentTable payments={data?.payments || []} /><CouponManagement /></>}
            {tab === "Refunds" && <RefundManagement />}
            {tab === "Reports" && <Reports data={data} />}
            {tab === "Revenue" && <RevenueReport data={data} />}
            {tab === "Payouts" && <PayoutManagement />}
            {tab === "Certificates" && <CertificateManagement />}
            {tab === "Website settings" && (
              <form className="admin-settings" onSubmit={saveSettings}>
                <label>Website name<input value={settings.siteName || ""} onChange={(event) => setSettings({ ...settings, siteName: event.target.value })} /></label>
                <label>Support email<input type="email" value={settings.supportEmail || ""} onChange={(event) => setSettings({ ...settings, supportEmail: event.target.value })} /></label>
                <label className="admin-check"><input type="checkbox" checked={Boolean(settings.maintenanceMode)} onChange={(event) => setSettings({ ...settings, maintenanceMode: event.target.checked })} /> Maintenance mode</label>
                <button type="submit">Save settings</button>
              </form>
            )}
            {tab === "Audit logs" && <AuditTable logs={data?.logs || []} />}
          </>
        )}
      </section>
    </main>
  );
}

function Overview({ data }) {
  const cards = [
    ["Users", data?.users], ["Companies", data?.companies], ["Jobs", data?.jobs],
    ["Internships", data?.internships], ["Courses", data?.courses],
    ["Applications", data?.applications], ["Revenue", `₹${data?.revenue || 0}`],
    ["New users (30d)", data?.newUsers30Days]
  ];
  return <><div className="admin-stat-grid">{cards.map(([label, value]) => <article key={label}><span>{label}</span><strong>{value ?? 0}</strong></article>)}</div><div className="admin-role-grid">{Object.entries(data?.roleCounts || {}).map(([role, count]) => <article key={role}><span>{role.replaceAll("_", " ")}</span><strong>{count}</strong></article>)}</div></>;
}

function UserTable({ users, showRole, onStatus }) {
  return <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Name</th><th>Email</th>{showRole && <th>Role</th>}<th>Status</th><th>Actions</th></tr></thead><tbody>{users.map((user) => <tr key={user._id}><td>{user.name}</td><td>{user.email}</td>{showRole && <td>{user.role}</td>}<td><span className={`status-pill ${user.status}`}>{user.status}</span></td><td><button onClick={() => onStatus(user._id, user.status === "blocked" ? "active" : "blocked")}>{user.status === "blocked" ? "Activate" : "Block"}</button></td></tr>)}</tbody></table></div>;
}

function CompanyTable({ companies, onStatus }) {
  return <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Company</th><th>Email</th><th>Owner</th><th>Industry</th><th>Documents</th><th>Status</th><th>Actions</th></tr></thead><tbody>{companies.map((company) => <tr key={company._id}><td>{company.name}{company.verified && <span className="verified-badge"> Verified</span>}</td><td>{company.email}</td><td>{company.owner?.name || "-"}</td><td>{company.industry || "-"}</td><td>{company.verificationDocuments?.length || 0}</td><td><span className={`status-pill ${company.status}`}>{company.status}</span></td><td><button onClick={() => onStatus(company._id, "approved")}>Approve</button><button className="danger" onClick={() => onStatus(company._id, "rejected")}>Reject</button></td></tr>)}</tbody></table></div>;
}

function ApprovalTable({ records, type, onStatus }) {
  return <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Title / Name</th><th>Submitted by</th><th>Status</th><th>Actions</th></tr></thead><tbody>{records.map((record) => <tr key={record._id}><td>{record.title || record.name}</td><td>{record.company?.name || record.instructor?.name || "-"}</td><td><span className={`status-pill ${record.status}`}>{record.status}</span></td><td><button onClick={() => onStatus(type, record._id, "approved")}>Approve</button><button className="danger" onClick={() => onStatus(type, record._id, "rejected")}>Reject</button></td></tr>)}</tbody></table></div>;
}

function InternTaskReviewTable({ tasks, applications, onAssigned, onReview }) {
  const [message, setMessage] = React.useState("");
  const [applicationToSelect, setApplicationToSelect] = React.useState("");
  const [assignment, setAssignment] = React.useState({ applicationId: "", title: "", description: "", dueDate: "" });
  const selectedApplications = applications.filter((application) => application.status === "Selected");
  const applicationsToSelect = applications.filter((application) => !["Selected", "Rejected"].includes(application.status));
  const selectIntern = async (event) => {
    event.preventDefault();
    setMessage("");
    try {
      await api.patch(`/applications/${applicationToSelect}/status`, { status: "Selected" });
      setApplicationToSelect("");
      await onAssigned();
    } catch (err) {
      setMessage(err.response?.data?.message || "Intern could not be selected.");
    }
  };
  const assignTask = async (event) => {
    event.preventDefault();
    setMessage("");
    try {
      await api.post("/internship-management/tasks", {
        ...assignment,
        dueDate: assignment.dueDate || undefined
      });
      setAssignment({ applicationId: "", title: "", description: "", dueDate: "" });
      setMessage("Task assigned.");
      await onAssigned();
    } catch (err) {
      setMessage(err.response?.data?.message || "Task could not be assigned.");
    }
  };
  const review = async (task, status) => {
    setMessage("");
    try {
      await onReview(task, status);
      setMessage(status === "Approved" ? "Task approved." : "Task rejected.");
    } catch (err) {
      setMessage(err.response?.data?.message || "Task review could not be saved.");
    }
  };
  const openProjectFile = async (task, index) => {
    setMessage("");
    try {
      const response = await api.get(`/internship-management/tasks/${task._id}/files/${index}`, { responseType: "blob" });
      const url = window.URL.createObjectURL(response.data);
      window.open(url, "_blank", "noopener,noreferrer");
      window.setTimeout(() => window.URL.revokeObjectURL(url), 60000);
    } catch (err) {
      setMessage(err.response?.data?.message || "Project file could not be opened.");
    }
  };
  return <div className="admin-table-wrap">
    {message && <div className="success-alert" role="status">{message}</div>}
    <form className="admin-settings" onSubmit={selectIntern}>
      <h2>Select an internship applicant</h2>
      <select required value={applicationToSelect} onChange={(event) => setApplicationToSelect(event.target.value)}>
        <option value="">Select an applicant</option>
        {applicationsToSelect.map((application) => <option key={application._id} value={application._id}>{application.candidate?.name || "Candidate"} — {application.listing?.title || "Internship"} ({application.status})</option>)}
      </select>
      <button type="submit" disabled={!applicationsToSelect.length}>Select intern</button>
    </form>
    <form className="admin-settings" onSubmit={assignTask}>
      <h2>Assign internship task</h2>
      <select required value={assignment.applicationId} onChange={(event) => setAssignment({ ...assignment, applicationId: event.target.value })}>
        <option value="">Select a chosen intern</option>
        {selectedApplications.map((application) => <option key={application._id} value={application._id}>{application.candidate?.name || "Candidate"} — {application.listing?.title || "Internship"}</option>)}
      </select>
      <input required placeholder="Task title" value={assignment.title} onChange={(event) => setAssignment({ ...assignment, title: event.target.value })} />
      <textarea required placeholder="Task description" value={assignment.description} onChange={(event) => setAssignment({ ...assignment, description: event.target.value })} />
      <label>Due date (optional)<input type="date" value={assignment.dueDate} onChange={(event) => setAssignment({ ...assignment, dueDate: event.target.value })} /></label>
      <button type="submit" disabled={!selectedApplications.length}>Assign task</button>
    </form>
    <table className="admin-table"><thead><tr><th>Intern</th><th>Company</th><th>Task</th><th>Submission</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>{tasks.map((task) => <tr key={task._id}>
        <td>{task.intern?.name || "-"}</td>
        <td>{task.company?.name || "-"}</td>
        <td>{task.title}{task.dueDate && <small>{`Due ${new Date(task.dueDate).toLocaleDateString()}`}</small>}</td>
        <td>{task.submissionNote || "-"}{task.projectFiles?.map((file, index) => <button type="button" key={`${file.name}-${index}`} onClick={() => openProjectFile(task, index)}>{file.name || `Project file ${index + 1}`}</button>)}</td>
        <td><span className={`status-pill ${task.status}`}>{task.status}</span></td>
        <td>{task.status === "Submitted" ? <><button onClick={() => review(task, "Approved")}>Approve</button><button className="danger" onClick={() => review(task, "Rejected")}>Reject</button></> : "-"}</td>
      </tr>)}</tbody>
    </table>
  </div>;
}

function PaymentTable({ payments }) {
  return <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>User</th><th>Purpose</th><th>Amount</th><th>Status</th><th>Date</th></tr></thead><tbody>{payments.map((payment) => <tr key={payment._id}><td>{payment.user?.name || "-"}</td><td>{payment.purpose}</td><td>₹{payment.amount}</td><td><span className={`status-pill ${payment.status}`}>{payment.status}</span></td><td>{new Date(payment.createdAt).toLocaleDateString()}</td></tr>)}</tbody></table></div>;
}

function CouponManagement() {
  const [form, setForm] = React.useState({ code: "", type: "percentage", value: "", maxDiscount: "", minimumAmount: "", maxUses: "", expiresAt: "" });
  const [message, setMessage] = React.useState("");
  const submit = async (event) => {
    event.preventDefault();
    try {
      await api.post("/payments/coupons", form);
      setMessage("Coupon created.");
      setForm({ code: "", type: "percentage", value: "", maxDiscount: "", minimumAmount: "", maxUses: "", expiresAt: "" });
    } catch (err) {
      setMessage(err.response?.data?.message || "Coupon could not be created.");
    }
  };
  return <form className="admin-settings" onSubmit={submit}><h2>Create coupon</h2>{message && <div className="success-alert">{message}</div>}<input required placeholder="Coupon code" value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} /><select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })}><option value="percentage">Percentage</option><option value="fixed">Fixed amount</option></select><input required type="number" min="1" placeholder="Value" value={form.value} onChange={(event) => setForm({ ...form, value: event.target.value })} /><input type="number" min="0" placeholder="Maximum discount" value={form.maxDiscount} onChange={(event) => setForm({ ...form, maxDiscount: event.target.value })} /><input type="number" min="0" placeholder="Minimum amount" value={form.minimumAmount} onChange={(event) => setForm({ ...form, minimumAmount: event.target.value })} /><input type="number" min="0" placeholder="Maximum uses" value={form.maxUses} onChange={(event) => setForm({ ...form, maxUses: event.target.value })} /><input type="date" value={form.expiresAt} onChange={(event) => setForm({ ...form, expiresAt: event.target.value })} /><button type="submit">Create coupon</button></form>;
}

function Reports({ data }) {
  return <div className="admin-report-grid"><article><h3>Payments by purpose</h3>{(data?.paymentByPurpose || []).map((item) => <p key={item._id}>{item._id}: {item.count} / ₹{item.amount}</p>)}</article><article><h3>Users by role</h3>{(data?.userByRole || []).map((item) => <p key={item._id}>{item._id}: {item.count}</p>)}</article><article><h3>Applications</h3>{(data?.applicationsByStatus || []).map((item) => <p key={item._id}>{item._id}: {item.count}</p>)}</article><article><h3>Listing statuses</h3>{(data?.listingStatus || []).map((item) => <div key={item.name}><strong>{item.name}</strong>{item.statuses.map((status) => <p key={status._id}>{status._id}: {status.count}</p>)}</div>)}</article></div>;
}

function RevenueReport({ data }) {
  return <div className="admin-report-grid"><article><h3>Gross revenue</h3><strong>₹{data?.grossRevenue || 0}</strong></article><article><h3>Paid payouts</h3><strong>₹{data?.payouts || 0}</strong></article><article><h3>Payments by purpose</h3>{(data?.paidPayments || []).map((item) => <p key={item._id}>{item._id}: ₹{item.revenue} ({item.transactions})</p>)}</article><article><h3>Subscriptions</h3>{(data?.subscriptions || []).map((item) => <p key={item._id}>{item._id}: {item.subscriptions} / ₹{item.amount}</p>)}</article><article><h3>Featured promotions</h3>{(data?.promotions || []).map((item) => <p key={item._id}>{item._id}: {item.promotions} / ₹{item.revenue}</p>)}</article><article><h3>Commission</h3>{(data?.commissions || []).map((item) => <p key={item._id}>{item._id}: net ₹{item.net}, fee ₹{item.platformFee}</p>)}</article></div>;
}

function PayoutManagement() {
  const [payouts, setPayouts] = React.useState([]);
  const [message, setMessage] = React.useState("");
  const load = React.useCallback(async () => {
    const response = await api.get("/revenue/payouts/admin");
    setPayouts(response.data.data.payouts || []);
  }, []);
  React.useEffect(() => { load(); }, [load]);
  const update = async (payout, status) => {
    await api.patch(`/revenue/payouts/admin/${payout._id}`, { status });
    setMessage(`Payout ${status}.`);
    await load();
  };
  return <div className="admin-table-wrap">{message && <div className="success-alert">{message}</div>}<table className="admin-table"><thead><tr><th>User</th><th>Role</th><th>Amount</th><th>Status</th><th>Actions</th></tr></thead><tbody>{payouts.map((payout) => <tr key={payout._id}><td>{payout.recipient?.name || "-"}</td><td>{payout.recipient?.role || payout.role}</td><td>₹{payout.amount}</td><td>{payout.status}</td><td><button onClick={() => update(payout, "approved")}>Approve</button><button onClick={() => update(payout, "paid")}>Mark paid</button><button className="danger" onClick={() => update(payout, "rejected")}>Reject</button></td></tr>)}</tbody></table></div>;
}

function AuditTable({ logs }) {
  return <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Entity</th><th>IP</th></tr></thead><tbody>{logs.map((log) => <tr key={log._id}><td>{new Date(log.createdAt).toLocaleString()}</td><td>{log.actor?.name || "-"}</td><td>{log.action}</td><td>{log.entityType}</td><td>{log.ip || "-"}</td></tr>)}</tbody></table></div>;
}

function CertificateManagement() {
  const [certificates, setCertificates] = React.useState([]);
  const [message, setMessage] = React.useState("");
  const load = React.useCallback(async () => {
    const response = await api.get("/certificates/mine");
    setCertificates(response.data.data.certificates || []);
  }, []);
  React.useEffect(() => { load(); }, [load]);
  const authorize = async (certificate) => {
    await api.patch(`/certificates/${certificate._id}/authorize`, { authorized: true });
    setMessage("Certificate authorized.");
    await load();
  };
  const revoke = async (certificate) => {
    await api.patch(`/certificates/${certificate._id}/revoke`, { reason: "Revoked by authorized administrator" });
    setMessage("Certificate revoked.");
    await load();
  };
  return <><div className="admin-table-wrap">{message && <div className="success-alert">{message}</div>}<table className="admin-table"><thead><tr><th>Title</th><th>Recipient</th><th>Number</th><th>Status</th><th>Actions</th></tr></thead><tbody>{certificates.map((certificate) => <tr key={certificate._id}><td>{certificate.title}</td><td>{certificate.recipient?.name || "-"}</td><td>{certificate.certificateNumber}</td><td>{certificate.revoked ? "Revoked" : certificate.authorized ? "Authorized" : "Pending"}</td><td><button onClick={() => authorize(certificate)}>Authorize</button><button className="danger" onClick={() => revoke(certificate)}>Revoke</button></td></tr>)}</tbody></table></div></>;
}

function RefundManagement() {
  const [refunds, setRefunds] = React.useState([]);
  const [message, setMessage] = React.useState("");
  const load = React.useCallback(async () => {
    const response = await api.get("/payments/refunds/admin");
    setRefunds(response.data.data.refunds || []);
  }, []);
  React.useEffect(() => { load(); }, [load]);
  const processRefund = async (refund, status) => {
    await api.patch(`/payments/refunds/${refund._id}/process`, { status });
    setMessage(`Refund request ${status}.`);
    await load();
  };
  return <><div className="admin-table-wrap">{message && <div className="success-alert">{message}</div>}<table className="admin-table"><thead><tr><th>User</th><th>Reason</th><th>Amount</th><th>Status</th><th>Actions</th></tr></thead><tbody>{refunds.map((refund) => <tr key={refund._id}><td>{refund.user?.name || "-"}</td><td>{refund.reason}</td><td>₹{refund.payment?.amount || 0}</td><td>{refund.status}</td><td><button onClick={() => processRefund(refund, "approved")}>Approve</button><button onClick={() => processRefund(refund, "processed")}>Process</button><button className="danger" onClick={() => processRefund(refund, "rejected")}>Reject</button></td></tr>)}</tbody></table></div></>;
}
