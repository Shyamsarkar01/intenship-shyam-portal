import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useLocation, useNavigate } from "react-router-dom";
import api from "./services/api";
import { LoginPage, RegistrationPage } from "./pages/AuthPages";
import InstructorDashboard from "./pages/InstructorDashboard";
import AdminDashboard from "./pages/AdminPages";

jest.mock("react-router-dom", () => ({
  Link: ({ children }) => children,
  Navigate: () => null,
  useLocation: jest.fn(),
  useNavigate: jest.fn(),
  useParams: jest.fn(() => ({}))
}));
jest.mock("./services/api", () => ({ get: jest.fn(), post: jest.fn() }));

function fillRegistrationForm() {
  fireEvent.change(screen.getByPlaceholderText("Full name"), {
    target: { value: "Test Candidate" }
  });
  fireEvent.change(screen.getByPlaceholderText("Email address"), {
    target: { value: "candidate@example.test" }
  });
  fireEvent.change(screen.getByPlaceholderText("Password (minimum 8 characters)"), {
    target: { value: "TestPassword123!" }
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  useNavigate.mockReturnValue(jest.fn());
  useLocation.mockReturnValue({ pathname: "/login", search: "", hash: "", state: null });
});

test("verified signup redirects to login with credentials prefilled and clears navigation state", async () => {
  const navigate = jest.fn();
  useNavigate.mockReturnValue(navigate);
  api.post.mockResolvedValue({
    data: { data: { user: { emailVerified: true } }, message: "Registration successful." }
  });
  render(<RegistrationPage accountType="candidate" />);

  fillRegistrationForm();
  fireEvent.click(screen.getByRole("button", { name: "Create Account" }));

  await waitFor(() => expect(navigate).toHaveBeenCalledWith("/login", {
    state: {
      signupCredentials: { email: "candidate@example.test", password: "TestPassword123!" }
    }
  }));
});

test("unverified signup stays on registration to preserve the verification flow", async () => {
  api.post.mockResolvedValue({
    data: { data: { user: { emailVerified: false } }, message: "Verify your email." }
  });
  const navigate = jest.fn();
  useNavigate.mockReturnValue(navigate);
  render(<RegistrationPage accountType="candidate" />);

  fillRegistrationForm();
  fireEvent.click(screen.getByRole("button", { name: "Create Account" }));

  expect(await screen.findByText("Verify your email.")).toBeInTheDocument();
  expect(navigate).not.toHaveBeenCalled();
});

test("login prefills signup credentials and removes them from history state", async () => {
  const navigate = jest.fn();
  useNavigate.mockReturnValue(navigate);
  useLocation.mockReturnValue({
    pathname: "/login",
    search: "",
    hash: "",
    state: { signupCredentials: { email: "candidate@example.test", password: "TestPassword123!" } }
  });

  render(<LoginPage />);

  expect(screen.getByPlaceholderText("Email address")).toHaveValue("candidate@example.test");
  expect(screen.getByPlaceholderText("Password")).toHaveValue("TestPassword123!");
  await waitFor(() => expect(navigate).toHaveBeenCalledWith("/login", {
    replace: true,
    state: null
  }));
});

test("course submission explains that a module is required", async () => {
  const course = { _id: "course-1", title: "Test course", status: "draft", modules: [] };
  api.get.mockImplementation((path) => Promise.resolve({
    data: { data: path === "/courses/instructor/mine"
      ? { courses: [course] }
      : { user: { name: "Test Instructor", role: "instructor" } } }
  }));
  localStorage.setItem("career_hub_user", JSON.stringify({ role: "instructor" }));
  render(<InstructorDashboard />);

  await waitFor(() => expect(screen.queryByText("Loading instructor data...")).not.toBeInTheDocument());
  fireEvent.click(screen.getByRole("button", { name: "Courses" }));
  fireEvent.click(await screen.findByRole("button", { name: "Submit" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("Add at least one module before submission.");
  expect(api.post).not.toHaveBeenCalled();
});

test("admin does not render previous tab data while the selected tab is loading", async () => {
  let resolveCompanies;
  api.get.mockImplementation((path) => {
    if (path === "/admin/companies") {
      return new Promise((resolve) => { resolveCompanies = resolve; });
    }
    return Promise.resolve({
      data: { data: { companies: 4, users: 5, jobs: 1, internships: 0, courses: 2, applications: 0, roleCounts: {} } }
    });
  });
  render(<AdminDashboard />);

  await screen.findByText("New users (30d)");
  fireEvent.click(screen.getByRole("button", { name: "Companies" }));

  expect(await screen.findByRole("status")).toHaveTextContent("Loading companies...");
  expect(screen.queryByRole("columnheader", { name: "Company" })).not.toBeInTheDocument();

  resolveCompanies({ data: { data: { companies: [] } } });

  expect(await screen.findByRole("columnheader", { name: "Company" })).toBeInTheDocument();
});
