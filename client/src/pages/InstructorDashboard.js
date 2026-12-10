import React, { useEffect, useState } from "react";
import api from "../services/api";
import LoadingSpinner from "../components/LoadingSpinner";
import ErrorState from "../components/ErrorState";

const TABS = ["Overview", "Profile", "Courses", "Students", "Earnings"];

export default function InstructorDashboard() {
  const [tab, setTab] = useState("Overview");
  const [courses, setCourses] = useState([]);
  const [profile, setProfile] = useState(JSON.parse(localStorage.getItem("career_hub_user") || "{}"));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [courseResponse, profileResponse] = await Promise.all([
        api.get("/courses/instructor/mine"),
        api.get("/auth/me")
      ]);
      setCourses(courseResponse.data.data.courses || []);
      setProfile(profileResponse.data.data.user);
      localStorage.setItem("career_hub_user", JSON.stringify(profileResponse.data.data.user));
    } catch (err) {
      setError(err.response?.data?.message || "Instructor dashboard could not be loaded.");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  return (
    <main className="company-panel">
      <aside className="company-panel-sidebar">
        <span className="company-panel-brand">Instructor Panel</span>
        {TABS.map((item) => <button key={item} className={tab === item ? "active" : ""} onClick={() => setTab(item)}>{item}</button>)}
      </aside>
      <section className="company-panel-content">
        <header className="company-panel-header"><div><span>INSTRUCTOR</span><h1>{tab}</h1></div><button onClick={load}>Refresh</button></header>
        {loading ? <LoadingSpinner label="Loading instructor data..." /> : error ? <ErrorState message={error} onRetry={load} /> : (
          <>
            {tab === "Overview" && <InstructorOverview courses={courses} profile={profile} />}
            {tab === "Profile" && <InstructorProfile profile={profile} onChanged={load} />}
            {tab === "Courses" && <CourseAuthoring courses={courses} onChanged={load} />}
            {tab === "Students" && <StudentManagement courses={courses} />}
            {tab === "Earnings" && <InstructorEarnings />}
          </>
        )}
      </section>
    </main>
  );
}

function InstructorOverview({ courses, profile }) {
  const totalStudents = courses.reduce((total, course) => total + (course.enrollmentCount || 0), 0);
  return (
    <><div className="company-stat-grid">
      <article><span>Courses</span><strong>{courses.length}</strong></article>
      <article><span>Approved</span><strong>{courses.filter((course) => course.status === "approved").length}</strong></article>
      <article><span>Pending</span><strong>{courses.filter((course) => course.status === "pending").length}</strong></article>
      <article><span>Students</span><strong>{totalStudents}</strong></article>
    </div><div className="company-activity"><h2>Instructor verification</h2><p>{profile.instructorVerified ? "Verified instructor" : "Verification pending"}</p></div></>
  );
}

function InstructorEarnings() {
  const [earnings, setEarnings] = useState(null);
  const [payouts, setPayouts] = useState([]);
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");
  const load = async () => {
    const [earningsResponse, payoutResponse] = await Promise.all([
      api.get("/revenue/earnings/mine"),
      api.get("/revenue/payouts/mine")
    ]);
    setEarnings(earningsResponse.data.data.earnings);
    setPayouts(payoutResponse.data.data.payouts || []);
  };
  useEffect(() => { load(); }, []);
  const requestPayout = async (event) => {
    event.preventDefault();
    try {
      await api.post("/revenue/payouts/request", { amount: Number(amount), payoutMethod: "bank" });
      setAmount("");
      setMessage("Payout request submitted.");
      await load();
    } catch (err) { setMessage(err.response?.data?.message || "Payout could not be requested."); }
  };
  return <><div className="company-stat-grid">{earnings && [["Gross", earnings.gross], ["Net", earnings.net], ["Paid", earnings.paid], ["Pending", earnings.pending]].map(([label, value]) => <article key={label}><span>{label}</span><strong>₹{value || 0}</strong></article>)}</div><form className="manager-form" onSubmit={requestPayout}><h2>Request payout</h2>{message && <div className="success-alert">{message}</div>}<input required type="number" min="1" placeholder="Amount" value={amount} onChange={(event) => setAmount(event.target.value)} /><button type="submit">Submit payout request</button></form><div className="company-table-wrap"><table className="company-table"><thead><tr><th>Amount</th><th>Status</th><th>Date</th></tr></thead><tbody>{payouts.map((payout) => <tr key={payout._id}><td>₹{payout.amount}</td><td>{payout.status}</td><td>{new Date(payout.createdAt).toLocaleDateString()}</td></tr>)}</tbody></table></div></>;
}

function InstructorProfile({ profile, onChanged }) {
  const [form, setForm] = useState({ name: profile.name || "", phone: profile.phone || "", instructorBio: profile.instructorBio || "" });
  const [message, setMessage] = useState("");
  const save = async (event) => {
    event.preventDefault();
    await api.put("/auth/profile", form);
    setMessage("Instructor profile saved.");
    await onChanged();
  };
  return <form className="manager-form" onSubmit={save}><h2>Instructor profile</h2>{message && <div className="success-alert">{message}</div>}<input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Name" /><input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} placeholder="Phone" /><textarea value={form.instructorBio} onChange={(event) => setForm({ ...form, instructorBio: event.target.value })} placeholder="Instructor biography" /><button type="submit">Save profile</button></form>;
}

export function CourseAuthoring({ courses, onChanged }) {
  const empty = {
    title: "", slug: "", category: "", level: "Beginner", language: "English",
    duration: "", price: 0, discountedPrice: "", description: "",
    modules: []
  };
  const [form, setForm] = useState(empty);
  const [editingId, setEditingId] = useState(null);
  const [message, setMessage] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [moduleTitle, setModuleTitle] = useState("");
  const [lessonTitle, setLessonTitle] = useState("");
  const [lessonVideoUrl, setLessonVideoUrl] = useState("");
  const [assignment, setAssignment] = useState({ title: "", description: "", dueDate: "", maxMarks: 100 });
  const [quiz, setQuiz] = useState({ title: "", type: "quiz", passingScore: 60, durationMinutes: 30, questionsText: "" });

  const saveCourse = async (event) => {
    event.preventEvent?.();
    event.preventDefault();
    try {
      const payload = { ...form, price: Number(form.price), discountedPrice: form.discountedPrice === "" ? undefined : Number(form.discountedPrice) };
      if (editingId) await api.patch(`/courses/${editingId}`, payload);
      else await api.post("/courses", payload);
      setForm(empty);
      setEditingId(null);
      setMessage("Course saved.");
      await onChanged();
    } catch (err) { setMessage(err.response?.data?.message || "Course could not be saved."); }
  };
  const edit = (course) => {
    setEditingId(course._id);
    setForm({
      title: course.title || "", slug: course.slug || "", category: course.category || "",
      level: course.level || "Beginner", language: course.language || "English",
      duration: course.duration || "", price: course.price || 0,
      discountedPrice: course.discountedPrice ?? "", description: course.description || "",
      modules: course.modules || []
    });
  };
  const addModule = () => {
    if (!moduleTitle) return;
    setForm({ ...form, modules: [...(form.modules || []), { title: moduleTitle, lessons: [] }] });
    setModuleTitle("");
  };
  const addLesson = (moduleIndex) => {
    if (!lessonTitle) return;
    const modules = (form.modules || []).map((module, index) => index === moduleIndex
      ? { ...module, lessons: [...(module.lessons || []), { title: lessonTitle, videoUrl: lessonVideoUrl, isFree: false }] }
      : module);
    setForm({ ...form, modules });
    setLessonTitle("");
    setLessonVideoUrl("");
  };
  const submitCourse = async (course) => {
    setMessage("");
    setSubmitError("");
    if (!course.modules?.length) {
      setSubmitError("Add at least one module before submission.");
      return;
    }
    try {
      await api.post(`/courses/${course._id}/submit`);
      setMessage("Course submitted for approval.");
      await onChanged();
    } catch (err) {
      setSubmitError(err.response?.data?.message || "Course could not be submitted.");
    }
  };
  const uploadThumbnail = async (courseId, event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append("thumbnail", file);
    await api.post(`/courses/${courseId}/thumbnail`, formData);
    await onChanged();
  };
  const uploadMaterials = async (courseId, event) => {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;
    const formData = new FormData();
    files.forEach((file) => formData.append("materials", file));
    await api.post(`/courses/${courseId}/materials`, formData);
  };
  const addAssignment = async (courseId) => {
    await api.put(`/courses/${courseId}/assignments`, assignment);
    setAssignment({ title: "", description: "", dueDate: "", maxMarks: 100 });
  };
  const createQuiz = async (courseId) => {
    try {
      const questions = quiz.questionsText.split("\n").filter(Boolean).map((line) => {
        const [question, ...options] = line.split("|");
        return { question: question?.trim(), options: options.slice(0, -1).map((item) => item.trim()), correctOption: Number(options[options.length - 1]) || 0, marks: 1 };
      });
      await api.post(`/lms/courses/${courseId}/quizzes`, {
        title: quiz.title,
        type: quiz.type,
        passingScore: Number(quiz.passingScore),
        durationMinutes: Number(quiz.durationMinutes),
        questions
      });
      setMessage("Quiz created.");
    } catch (err) {
      setMessage(err.response?.data?.message || "Quiz could not be created.");
    }
  };

  return (
    <div className="job-manager-layout">
      {submitError && <div className="alert" role="alert">{submitError}</div>}
      {message && <div className="success-alert">{message}</div>}
      <form className="manager-form" onSubmit={saveCourse}>
        <h2>{editingId ? "Edit course" : "Create course"}</h2>
        <input required placeholder="Course title" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
        <input placeholder="Slug" value={form.slug} onChange={(event) => setForm({ ...form, slug: event.target.value })} />
        <input placeholder="Category" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} />
        <select value={form.level} onChange={(event) => setForm({ ...form, level: event.target.value })}><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select>
        <input placeholder="Language" value={form.language} onChange={(event) => setForm({ ...form, language: event.target.value })} />
        <input placeholder="Duration" value={form.duration} onChange={(event) => setForm({ ...form, duration: event.target.value })} />
        <input type="number" min="0" placeholder="Price" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} />
        <input type="number" min="0" placeholder="Discounted price" value={form.discountedPrice} onChange={(event) => setForm({ ...form, discountedPrice: event.target.value })} />
        <textarea placeholder="Course description" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
        <div><input placeholder="Module title" value={moduleTitle} onChange={(event) => setModuleTitle(event.target.value)} /><button type="button" onClick={addModule}>Add module</button></div>
        {(form.modules || []).map((module, index) => <div className="course-module" key={`${module.title}-${index}`}><strong>{module.title}</strong>{(module.lessons || []).map((lesson, lessonIndex) => <p key={`${lesson.title}-${lessonIndex}`}>{lesson.title}</p>)}<input placeholder="Lesson title" value={lessonTitle} onChange={(event) => setLessonTitle(event.target.value)} /><input placeholder="Video URL" value={lessonVideoUrl} onChange={(event) => setLessonVideoUrl(event.target.value)} /><button type="button" onClick={() => addLesson(index)}>Add lesson</button></div>)}
        <button type="submit">{editingId ? "Update course" : "Create course"}</button>
      </form>
      <div className="company-table-wrap">
        <table className="company-table">
          <thead><tr><th>Course</th><th>Status</th><th>Students</th><th>Actions</th></tr></thead>
          <tbody>{courses.map((course) => (
            <tr key={course._id}>
              <td>{course.title}</td>
              <td><span className={`status-pill ${course.status}`}>{course.status}</span></td>
              <td>{course.enrollmentCount || 0}</td>
              <td>
                <button onClick={() => edit(course)}>Edit</button>
                <label className="upload-button">Thumbnail<input type="file" accept=".jpg,.jpeg,.png,.webp" onChange={(event) => uploadThumbnail(course._id, event)} /></label>
                <label className="upload-button">Materials<input type="file" multiple onChange={(event) => uploadMaterials(course._id, event)} /></label>
                <button onClick={() => submitCourse(course)}>Submit</button>
              </td>
            </tr>
          ))}</tbody>
        </table>
        {editingId && <div className="manager-form">
          <h2>Add assignment</h2>
          <input placeholder="Assignment title" value={assignment.title} onChange={(event) => setAssignment({ ...assignment, title: event.target.value })} />
          <textarea placeholder="Description" value={assignment.description} onChange={(event) => setAssignment({ ...assignment, description: event.target.value })} />
          <input type="date" value={assignment.dueDate} onChange={(event) => setAssignment({ ...assignment, dueDate: event.target.value })} />
          <input type="number" min="1" value={assignment.maxMarks} onChange={(event) => setAssignment({ ...assignment, maxMarks: Number(event.target.value) })} />
          <button type="button" onClick={() => addAssignment(editingId)}>Add assignment</button>
          <h2>Create quiz / assessment</h2>
          <input placeholder="Assessment title" value={quiz.title} onChange={(event) => setQuiz({ ...quiz, title: event.target.value })} />
          <select value={quiz.type} onChange={(event) => setQuiz({ ...quiz, type: event.target.value })}><option value="quiz">Quiz</option><option value="mcq">MCQ Test</option><option value="final-assessment">Final Assessment</option></select>
          <input type="number" min="0" max="100" placeholder="Passing %" value={quiz.passingScore} onChange={(event) => setQuiz({ ...quiz, passingScore: event.target.value })} />
          <input type="number" min="1" placeholder="Duration minutes" value={quiz.durationMinutes} onChange={(event) => setQuiz({ ...quiz, durationMinutes: event.target.value })} />
          <textarea placeholder="Question | Option 1 | Option 2 | ... | correct index" value={quiz.questionsText} onChange={(event) => setQuiz({ ...quiz, questionsText: event.target.value })} />
          <button type="button" onClick={() => createQuiz(editingId)}>Create assessment</button>
        </div>}
      </div>
    </div>
  );
}

function StudentManagement({ courses }) {
  const [courseId, setCourseId] = useState(courses[0]?._id || "");
  const [students, setStudents] = useState([]);
  useEffect(() => {
    if (!courseId) return;
    api.get(`/courses/${courseId}/students`).then(({ data }) => setStudents(data.data.students || []));
  }, [courseId]);
  return <><label>Course<select value={courseId} onChange={(event) => setCourseId(event.target.value)}><option value="">Select course</option>{courses.map((course) => <option key={course._id} value={course._id}>{course.title}</option>)}</select></label><div className="company-table-wrap"><table className="company-table"><thead><tr><th>Student</th><th>Email</th><th>Progress</th><th>Enrolled</th><th>Certificate</th></tr></thead><tbody>{students.map((item) => <tr key={item.enrollmentId}><td>{item.student?.name || "-"}</td><td>{item.student?.email || "-"}</td><td>{item.progress || 0}%</td><td>{new Date(item.enrolledAt).toLocaleDateString()}</td><td>{item.progress >= 100 ? <button onClick={async () => { await api.post(`/certificates/course/${item.enrollmentId}/issue`); }}>Issue certificate</button> : "-"}</td></tr>)}</tbody></table></div></>;
}
