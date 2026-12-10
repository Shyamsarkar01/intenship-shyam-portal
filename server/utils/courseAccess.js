const { failure } = require("./response");

function canManageCourses(user) {
  if (["super_admin", "instructor", "company_owner"].includes(user.role)) return true;
  return user.role === "company_manager"
    && Boolean(user.company)
    && (user.managerPermissions || []).includes("manage_courses");
}

function courseScope(user) {
  if (user.role === "super_admin") return {};
  if (["company_owner", "company_manager"].includes(user.role)) {
    return user.company ? { company: user.company } : { _id: null };
  }
  return { instructor: user._id };
}

function courseManagementAccess(req, res, next) {
  if (!canManageCourses(req.user)) return failure(res, "Permission denied", 403);
  return next();
}

module.exports = { canManageCourses, courseScope, courseManagementAccess };
