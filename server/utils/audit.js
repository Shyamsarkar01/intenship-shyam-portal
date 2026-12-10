const { AuditLog } = require("../models");

async function writeAuditLog(req, action, entityType, entityId = null, details = {}) {
  await AuditLog.create({
    actor: req.user._id,
    action,
    entityType,
    entityId,
    details,
    ip: req.ip,
    userAgent: req.get("user-agent") || ""
  });
}

module.exports = { writeAuditLog };
