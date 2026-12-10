const test = require("node:test");
const assert = require("node:assert/strict");
const { canManageCourses, courseScope } = require("../utils/courseAccess");
const {
  requiredInternshipEndDate,
  internshipDurationComplete,
  allTasksAdminApproved
} = require("../utils/internshipCompletion");

test("course editing is limited to instructors and authorized company managers", () => {
  assert.equal(canManageCourses({ role: "instructor" }), true);
  assert.equal(canManageCourses({ role: "company_owner", company: "company-1" }), true);
  assert.equal(canManageCourses({
    role: "company_manager",
    company: "company-1",
    managerPermissions: ["manage_courses"]
  }), true);
  assert.equal(canManageCourses({ role: "company_manager", company: "company-1" }), false);
  assert.deepEqual(courseScope({
    role: "company_manager",
    company: "company-1",
    managerPermissions: ["manage_courses"]
  }), { company: "company-1" });
});

test("internship completion requires every task to be approved by a super admin", () => {
  assert.equal(allTasksAdminApproved([
    { status: "Approved", reviewedBy: { role: "super_admin" } }
  ]), true);
  assert.equal(allTasksAdminApproved([
    { status: "Approved", reviewedBy: { role: "company_owner" } }
  ]), false);
  assert.equal(allTasksAdminApproved([
    { status: "Approved", reviewedBy: { role: "super_admin" } },
    { status: "Submitted", reviewedBy: null }
  ]), false);
  assert.equal(allTasksAdminApproved([]), false);
});

test("internship completion honors the full 30, 45, or 60 day duration", () => {
  const start = new Date("2025-01-01T00:00:00.000Z");
  for (const days of [30, 45, 60]) {
    const end = requiredInternshipEndDate(start, days, new Date("2025-01-02T00:00:00.000Z"));
    const expected = new Date(start.getTime() + days * 24 * 60 * 60 * 1000);
    assert.equal(end.getTime(), expected.getTime());
    assert.equal(internshipDurationComplete(end, new Date(end.getTime() - 1)), false);
    assert.equal(internshipDurationComplete(end, end), true);
  }
});
