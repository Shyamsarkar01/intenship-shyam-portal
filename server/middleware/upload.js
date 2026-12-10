const fs = require("fs");
const path = require("path");
const multer = require("multer");
const crypto = require("crypto");

const uploadRoot = path.resolve(process.cwd(), "uploads");
["profiles", "resumes", "companies", "documents", "offers", "internships", "courses"].forEach((folder) => {
  fs.mkdirSync(path.join(uploadRoot, folder), { recursive: true });
});

function secureStorage(folder) {
  return multer.diskStorage({
    destination: (_req, _file, callback) => callback(null, path.join(uploadRoot, folder)),
    filename: (req, file, callback) => {
      const extension = path.extname(file.originalname).toLowerCase();
      callback(null, `${req.user._id}_${crypto.randomBytes(12).toString("hex")}${extension}`);
    }
  });
}

function fileFilter(allowedMimeTypes, allowedExtensions) {
  return (_req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    if (allowedMimeTypes.includes(file.mimetype) && allowedExtensions.includes(extension)) {
      callback(null, true);
    } else {
      callback(Object.assign(new Error("Unsupported file type"), { statusCode: 400 }));
    }
  };
}

const imageUpload = multer({
  storage: secureStorage("profiles"),
  limits: { fileSize: 3 * 1024 * 1024, files: 1 },
  fileFilter: fileFilter(["image/jpeg", "image/png", "image/webp"], [".jpg", ".jpeg", ".png", ".webp"])
});

const resumeUpload = multer({
  storage: secureStorage("resumes"),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: fileFilter(["application/pdf"], [".pdf"])
});

const companyLogoUpload = multer({
  storage: secureStorage("companies"),
  limits: { fileSize: 3 * 1024 * 1024, files: 1 },
  fileFilter: fileFilter(["image/jpeg", "image/png", "image/webp"], [".jpg", ".jpeg", ".png", ".webp"])
});

const companyDocumentUpload = multer({
  storage: secureStorage("documents"),
  limits: { fileSize: 10 * 1024 * 1024, files: 5 },
  fileFilter: fileFilter(
    ["application/pdf", "image/jpeg", "image/png", "image/webp"],
    [".pdf", ".jpg", ".jpeg", ".png", ".webp"]
  )
});

const offerLetterUpload = multer({
  storage: secureStorage("offers"),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: fileFilter(["application/pdf"], [".pdf"])
});

const projectFileUpload = multer({
  storage: secureStorage("internships"),
  limits: { fileSize: 10 * 1024 * 1024, files: 5 },
  fileFilter: fileFilter(
    ["application/pdf", "application/zip", "application/x-zip-compressed", "text/plain",
      "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "image/jpeg", "image/png"],
    [".pdf", ".zip", ".txt", ".doc", ".docx", ".jpg", ".jpeg", ".png"]
  )
});

const courseThumbnailUpload = multer({
  storage: secureStorage("courses"),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: fileFilter(["image/jpeg", "image/png", "image/webp"], [".jpg", ".jpeg", ".png", ".webp"])
});

const courseMaterialUpload = multer({
  storage: secureStorage("courses"),
  limits: { fileSize: 20 * 1024 * 1024, files: 10 },
  fileFilter: fileFilter(
    ["application/pdf", "application/zip", "application/x-zip-compressed", "text/plain",
      "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "image/jpeg", "image/png", "video/mp4"],
    [".pdf", ".zip", ".txt", ".doc", ".docx", ".jpg", ".jpeg", ".png", ".mp4"]
  )
});

module.exports = { imageUpload, resumeUpload, companyLogoUpload, companyDocumentUpload, offerLetterUpload, projectFileUpload, courseThumbnailUpload, courseMaterialUpload, uploadRoot };
