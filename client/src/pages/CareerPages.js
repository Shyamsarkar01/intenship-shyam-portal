import React, { useEffect, useState } from "react";
import api from "../services/api";
import LoadingSpinner from "../components/LoadingSpinner";

export default function CareerIntelligencePage() {
  const [tab, setTab] = useState("Recommendations");
  const [loading, setLoading] = useState(true);
  const [jobRecommendations, setJobRecommendations] = useState([]);
  const [courseRecommendations, setCourseRecommendations] = useState([]);
  const [resumeAnalysis, setResumeAnalysis] = useState(null);
  const [guidance, setGuidance] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [referralCode, setReferralCode] = useState("");
  const [claimCode, setClaimCode] = useState("");
  const [message, setMessage] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [suggestions, setSuggestions] = useState([]);

  useEffect(() => {
    Promise.allSettled([
      api.get("/career/recommendations/jobs"),
      api.get("/career/recommendations/courses"),
      api.get("/career/resume/analysis"),
      api.get("/career/guidance"),
      api.get("/career/analytics")
    ]).then(([jobs, courses, resume, careerGuidance, careerAnalytics]) => {
      if (jobs.status === "fulfilled") setJobRecommendations(jobs.value.data.data.recommendations || []);
      if (courses.status === "fulfilled") setCourseRecommendations(courses.value.data.data.recommendations || []);
      if (resume.status === "fulfilled") setResumeAnalysis(resume.value.data.data);
      if (careerGuidance.status === "fulfilled") setGuidance(careerGuidance.value.data.data);
      if (careerAnalytics.status === "fulfilled") setAnalytics(careerAnalytics.value.data.data.analytics);
    }).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      const { data } = await api.get(`/career/search/suggestions?q=${encodeURIComponent(searchQuery)}`);
      setSuggestions(data.data.suggestions || []);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const createReferral = async () => {
    const { data } = await api.post("/career/referrals/create");
    setReferralCode(data.data.referral.code);
  };
  const claimReferral = async () => {
    try {
      await api.post("/career/referrals/claim", { code: claimCode });
      setMessage("Referral claimed.");
    } catch (err) {
      setMessage(err.response?.data?.message || "Referral could not be claimed.");
    }
  };

  if (loading) return <main className="profile-page"><LoadingSpinner label="Building career intelligence..." /></main>;
  return (
    <main className="profile-page">
      <div className="profile-heading"><div><span>AI CAREER ASSISTANT</span><h1>Career Intelligence</h1></div></div>
      <div className="filter-bar"><button onClick={() => setTab("Recommendations")}>Recommendations</button><button onClick={() => setTab("Resume")}>Resume Analysis</button><button onClick={() => setTab("Guidance")}>Guidance</button><button onClick={() => setTab("Referrals")}>Referrals</button><button onClick={() => setTab("Analytics")}>Analytics</button></div>
      {tab === "Recommendations" && <><div className="career-search"><input placeholder="Search suggestions" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} />{suggestions.length > 0 && <div className="suggestion-list">{suggestions.map((item) => <button key={item} onClick={() => setSearchQuery(item)}>{item}</button>)}</div>}</div><h2>Recommended jobs</h2><div className="cards-grid">{jobRecommendations.map((item) => <article className="course-card" key={item.job._id}><h3>{item.job.title}</h3><p>{item.job.company?.name}</p><p>Skill match: {item.score}%</p><p>{item.matchedSkills.join(", ") || "Profile-aligned opportunity"}</p></article>)}</div><h2>Recommended courses</h2><div className="cards-grid">{courseRecommendations.map((item) => <article className="course-card" key={item.course._id}><h3>{item.course.title}</h3><p>Recommendation score: {item.score}%</p><p>{item.matchedSkills.join(", ") || "Popular course in your career area"}</p></article>)}</div></>}
      {tab === "Resume" && resumeAnalysis && <div className="profile-status"><h2>Resume score: {resumeAnalysis.resumeScore}%</h2><p>Keyword score: {resumeAnalysis.keywordScore}%</p><p><strong>Matched:</strong> {resumeAnalysis.matchedKeywords.join(", ") || "None"}</p><p><strong>Missing:</strong> {resumeAnalysis.missingKeywords.join(", ")}</p></div>}
      {tab === "Guidance" && guidance && <div className="profile-status"><h2>Career guidance</h2>{guidance.careerGuidance.map((item) => <p key={item}>• {item}</p>)}<h2>Interview preparation</h2>{guidance.interviewPreparation.map((item) => <p key={item}>• {item}</p>)}</div>}
      {tab === "Referrals" && <div className="profile-status"><h2>Referral system</h2>{message && <div className="success-alert">{message}</div>}<button className="primary-button" onClick={createReferral}>Create referral code</button>{referralCode && <p>Your referral code: <strong>{referralCode}</strong></p>}<input placeholder="Referral code to claim" value={claimCode} onChange={(event) => setClaimCode(event.target.value)} /><button className="secondary-button" onClick={claimReferral}>Claim referral</button></div>}
      {tab === "Analytics" && analytics && <div className="company-stat-grid"><article><span>Applications</span><strong>{analytics.applications}</strong></article><article><span>Enrollments</span><strong>{analytics.enrollments}</strong></article><article><span>Average progress</span><strong>{analytics.averageCourseProgress}%</strong></article><article><span>Skills</span><strong>{analytics.skills}</strong></article></div>}
    </main>
  );
}
