const mongoose = require("mongoose");
const { Schema, model } = mongoose;

const userSchema = new Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
  email: {
    type: String, required: true, unique: true, lowercase: true, trim: true, index: true,
    match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Please enter a valid email address"]
  },
  phone: { type: String, trim: true, maxlength: 20 },
  password: {
    type: String, required: true, select: false,
    minlength: [8, "Password must contain at least 8 characters"]
  },
  role: {
    type: String,
    enum: ["super_admin", "company_owner", "company_manager", "candidate", "instructor"],
    default: "candidate",
    required: true
  },
  status: { type: String, enum: ["active", "blocked", "pending"], default: "pending" },
  emailVerified: { type: Boolean, default: false },
  emailVerificationTokenHash: { type: String, select: false },
  emailVerificationExpires: { type: Date, select: false },
  passwordResetTokenHash: { type: String, select: false },
  passwordResetExpires: { type: Date, select: false },
  refreshTokens: [{
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    createdAt: { type: Date, default: Date.now },
    revokedAt: Date
  }],
  loginHistory: [{
    at: { type: Date, default: Date.now },
    ip: String,
    userAgent: String
  }],
  avatar: String,
  profile: { type: Schema.Types.Mixed, default: {} },
  company: { type: Schema.Types.ObjectId, ref: "Company", default: null },
  managerPermissions: [{
    type: String,
    enum: ["manage_jobs", "manage_internships", "manage_applications", "manage_courses", "manage_profile"]
  }],
  instructorVerified: { type: Boolean, default: false, index: true },
  instructorVerifiedAt: Date,
  instructorBio: { type: String, maxlength: 3000, default: "" }
}, { timestamps: true });

const companySchema = new Schema({
  name: { type: String, required: true },
  email: { type: String, required: true },
  phone: String,
  logo: String,
  logoPath: { type: String, select: false },
  website: String,
  industry: String,
  size: String,
  location: String,
  description: String,
  featured: { type: Boolean, default: false },
  featuredUntil: Date,
  verificationDetails: String,
  verified: { type: Boolean, default: false, index: true },
  isSample: { type: Boolean, default: false },
  verifiedAt: Date,
  verificationDocuments: [{
    name: { type: String, required: true },
    type: { type: String, required: true },
    path: { type: String, required: true, select: false },
    uploadedAt: { type: Date, default: Date.now }
  }],
  rejectionReason: String,
  status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" },
  owner: { type: Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true });

const candidateProfileSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true, index: true },
  headline: { type: String, trim: true, maxlength: 160, default: "" },
  summary: { type: String, trim: true, maxlength: 3000, default: "" },
  city: { type: String, trim: true, maxlength: 100, default: "" },
  phone: { type: String, trim: true, maxlength: 20, default: "" },
  photoUrl: { type: String, default: "" },
  photoPath: { type: String, default: "", select: false },
  resumeUrl: { type: String, default: "" },
  resumePath: { type: String, default: "", select: false },
  savedJobs: [{ type: Schema.Types.ObjectId, ref: "Job" }],
  savedInternships: [{ type: Schema.Types.ObjectId, ref: "Internship" }],
  skills: [{ type: String, trim: true, maxlength: 60 }],
  education: [{
    degree: { type: String, trim: true, maxlength: 120 },
    institution: { type: String, trim: true, maxlength: 160 },
    startYear: Number,
    endYear: Number,
    grade: { type: String, trim: true, maxlength: 40 }
  }],
  experience: [{
    title: { type: String, trim: true, maxlength: 120 },
    company: { type: String, trim: true, maxlength: 160 },
    location: { type: String, trim: true, maxlength: 100 },
    startDate: Date,
    endDate: Date,
    current: { type: Boolean, default: false },
    description: { type: String, trim: true, maxlength: 2000 }
  }],
  projects: [{
    title: { type: String, trim: true, maxlength: 160 },
    description: { type: String, trim: true, maxlength: 2000 },
    url: { type: String, trim: true, maxlength: 500 }
  }],
  certifications: [{
    name: { type: String, trim: true, maxlength: 160 },
    issuer: { type: String, trim: true, maxlength: 160 },
    issuedAt: Date,
    credentialUrl: { type: String, trim: true, maxlength: 500 }
  }],
  portfolioUrl: { type: String, trim: true, maxlength: 500, default: "" },
  linkedinUrl: { type: String, trim: true, maxlength: 500, default: "" }
}, { timestamps: true });

candidateProfileSchema.index({ skills: 1, city: 1 });

const jobSchema = new Schema({
  title: { type: String, required: true, index: true },
  company: { type: Schema.Types.ObjectId, ref: "Company", required: true, index: true },
  assignedTo: { type: Schema.Types.ObjectId, ref: "User", default: null },
  hiringResponsibility: { type: String, trim: true, maxlength: 200, default: "" },
  category: String,
  skills: [String],
  location: String,
  jobType: { type: String, enum: ["Full-time", "Part-time", "Remote", "Hybrid", "Contract"] },
  salary: String,
  experience: String,
  qualification: String,
  description: String,
  deadline: Date,
  vacancies: { type: Number, default: 1 },
  featured: { type: Boolean, default: false },
  featuredUntil: Date,
  isSample: { type: Boolean, default: false },
  status: { type: String, enum: ["draft", "pending", "approved", "rejected"], default: "pending" }
}, { timestamps: true });

const internshipSchema = new Schema({
  title: { type: String, required: true },
  company: { type: Schema.Types.ObjectId, ref: "Company", required: true },
  assignedTo: { type: Schema.Types.ObjectId, ref: "User", default: null },
  hiringResponsibility: { type: String, trim: true, maxlength: 200, default: "" },
  durationDays: { type: Number, enum: [30, 45, 60, 90, 120] },
  stipend: String,
  workMode: { type: String, enum: ["Remote", "On-site", "Hybrid"] },
  skills: [String],
  startDate: Date,
  endDate: Date,
  location: String,
  deadline: Date,
  certificate: { type: Boolean, default: false },
  isSample: { type: Boolean, default: false },
  description: String,
  status: { type: String, enum: ["draft", "pending", "approved", "rejected"], default: "pending" }
}, { timestamps: true });

const applicationSchema = new Schema({
  candidate: { type: Schema.Types.ObjectId, ref: "User", required: true },
  company: { type: Schema.Types.ObjectId, ref: "Company", default: null, index: true },
  assignedTo: { type: Schema.Types.ObjectId, ref: "User", default: null },
  listingType: { type: String, enum: ["job", "internship"], required: true },
  listing: { type: Schema.Types.ObjectId, required: true, refPath: "listingTypeModel" },
  listingTypeModel: { type: String, enum: ["Job", "Internship"], required: true },
  resume: String,
  coverLetter: String,
  status: { type: String, enum: ["Applied", "Under Review", "Shortlisted", "Interview Scheduled", "Selected", "Rejected"], default: "Applied" },
  interview: Schema.Types.Mixed,
  statusHistory: [{
    status: { type: String, required: true },
    at: { type: Date, default: Date.now },
    changedBy: { type: Schema.Types.ObjectId, ref: "User" },
    note: String
  }],
  offerLetter: String,
  offerLetterPath: { type: String, select: false },
  offerDetails: Schema.Types.Mixed,
  internStatus: {
    type: String,
    enum: ["Not Started", "Ongoing", "Completed", "Cancelled"],
    default: "Not Started"
  },
  internshipStartDate: Date,
  internshipEndDate: Date
}, { timestamps: true });

const courseSchema = new Schema({
  title: { type: String, required: true },
  slug: { type: String, unique: true, index: true },
  thumbnail: String,
  thumbnailPath: { type: String, select: false },
  description: String,
  instructor: { type: Schema.Types.ObjectId, ref: "User", required: true },
  company: { type: Schema.Types.ObjectId, ref: "Company", default: null, index: true },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  isSample: { type: Boolean, default: false },
  category: String,
  duration: String,
  price: { type: Number, default: 0 },
  discountedPrice: Number,
  level: { type: String, enum: ["Beginner", "Intermediate", "Advanced"] },
  language: { type: String, default: "English" },
  modules: [{ title: String, lessons: [{ title: String, videoUrl: String, duration: String, resources: [String], isFree: Boolean }] }],
  assignments: [{
    title: { type: String, trim: true, maxlength: 160 },
    description: { type: String, trim: true, maxlength: 3000 },
    dueDate: Date,
    maxMarks: { type: Number, default: 100 }
  }],
  learningMaterials: [{
    name: String,
    path: { type: String, select: false },
    mimeType: String,
    uploadedAt: { type: Date, default: Date.now }
  }],
  status: { type: String, enum: ["draft", "pending", "approved", "rejected"], default: "draft" },
  rating: { type: Number, default: 0 },
  enrollmentCount: { type: Number, default: 0 }
}, { timestamps: true });

const courseReviewSchema = new Schema({
  course: { type: Schema.Types.ObjectId, ref: "Course", required: true, index: true },
  user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  rating: { type: Number, required: true, min: 1, max: 5 },
  title: { type: String, trim: true, maxlength: 160, default: "" },
  comment: { type: String, trim: true, maxlength: 3000, default: "" },
  status: { type: String, enum: ["visible", "hidden"], default: "visible" }
}, { timestamps: true });

courseReviewSchema.index({ course: 1, user: 1 }, { unique: true });

const courseWishlistSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  course: { type: Schema.Types.ObjectId, ref: "Course", required: true, index: true }
}, { timestamps: true });

courseWishlistSchema.index({ user: 1, course: 1 }, { unique: true });

const courseCartSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true, index: true },
  courses: [{ type: Schema.Types.ObjectId, ref: "Course" }],
  updatedAt: { type: Date, default: Date.now }
}, { timestamps: true });

const courseQuizSchema = new Schema({
  course: { type: Schema.Types.ObjectId, ref: "Course", required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  type: { type: String, enum: ["quiz", "mcq", "final-assessment"], default: "quiz" },
  questions: [{
    question: { type: String, required: true, trim: true, maxlength: 1000 },
    options: [{ type: String, trim: true, maxlength: 300 }],
    correctOption: { type: Number, required: true, min: 0 },
    marks: { type: Number, default: 1, min: 1 }
  }],
  passingScore: { type: Number, default: 60, min: 0, max: 100 },
  durationMinutes: { type: Number, default: 30, min: 1 }
}, { timestamps: true });

const quizAttemptSchema = new Schema({
  quiz: { type: Schema.Types.ObjectId, ref: "CourseQuiz", required: true, index: true },
  course: { type: Schema.Types.ObjectId, ref: "Course", required: true, index: true },
  student: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  answers: [{ questionIndex: Number, selectedOption: Number }],
  score: { type: Number, default: 0 },
  maxScore: { type: Number, default: 0 },
  percentage: { type: Number, default: 0 },
  passed: { type: Boolean, default: false },
  submittedAt: { type: Date, default: Date.now }
}, { timestamps: true });

const enrollmentSchema = new Schema({
  student: { type: Schema.Types.ObjectId, ref: "User", required: true },
  course: { type: Schema.Types.ObjectId, ref: "Course", required: true },
  payment: { type: Schema.Types.ObjectId, ref: "Payment" },
  progress: { type: Number, default: 0, min: 0, max: 100 },
  completedLessons: [{ type: String }],
  lastLesson: { type: String, default: "" },
  learningHistory: [{
    lessonId: String,
    moduleTitle: String,
    lessonTitle: String,
    watchedAt: { type: Date, default: Date.now },
    durationWatchedSeconds: { type: Number, default: 0 }
  }],
  completedAt: Date,
  certificateAvailable: { type: Boolean, default: false }
}, { timestamps: true });

const paymentSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: "User", required: true },
  purpose: { type: String, enum: ["course", "featured-job", "subscription"], required: true },
  reference: { type: Schema.Types.ObjectId, required: true },
  amount: { type: Number, required: true },
  originalAmount: { type: Number, default: 0 },
  discountAmount: { type: Number, default: 0 },
  couponCode: { type: String, default: "" },
  currency: { type: String, default: "INR" },
  razorpayOrderId: String,
  razorpayPaymentId: String,
  razorpaySignature: String,
  invoiceNumber: { type: String, unique: true, sparse: true, index: true },
  failedReason: String,
  webhookEventId: String,
  status: { type: String, enum: ["created", "paid", "failed", "refunded"], default: "created" }
}, { timestamps: true });

paymentSchema.index({ user: 1, purpose: 1, reference: 1, status: 1 });

const couponSchema = new Schema({
  code: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
  type: { type: String, enum: ["percentage", "fixed"], required: true },
  value: { type: Number, required: true, min: 0 },
  maxDiscount: { type: Number, default: null },
  minimumAmount: { type: Number, default: 0 },
  maxUses: { type: Number, default: 0 },
  usedCount: { type: Number, default: 0 },
  expiresAt: Date,
  active: { type: Boolean, default: true }
}, { timestamps: true });

const refundRequestSchema = new Schema({
  payment: { type: Schema.Types.ObjectId, ref: "Payment", required: true, index: true },
  user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  reason: { type: String, required: true, trim: true, maxlength: 1000 },
  status: { type: String, enum: ["pending", "approved", "rejected", "processed"], default: "pending" },
  adminNote: { type: String, maxlength: 1000, default: "" },
  processedAt: Date
}, { timestamps: true });

const monetizationSubscriptionSchema = new Schema({
  company: { type: Schema.Types.ObjectId, ref: "Company", required: true, index: true },
  owner: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  plan: { type: String, enum: ["free", "basic", "premium"], default: "free" },
  billingCycle: { type: String, enum: ["monthly", "yearly"], default: "monthly" },
  amount: { type: Number, default: 0, min: 0 },
  status: { type: String, enum: ["active", "cancelled", "expired", "pending"], default: "active" },
  startsAt: { type: Date, default: Date.now },
  expiresAt: Date,
  paidPayment: { type: Schema.Types.ObjectId, ref: "Payment", default: null }
}, { timestamps: true });

monetizationSubscriptionSchema.index({ company: 1, status: 1 });

const promotionSchema = new Schema({
  owner: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  company: { type: Schema.Types.ObjectId, ref: "Company", required: true, index: true },
  listingType: { type: String, enum: ["job", "internship"], required: true },
  listing: { type: Schema.Types.ObjectId, required: true, refPath: "listingTypeModel" },
  listingTypeModel: { type: String, enum: ["Job", "Internship"], required: true },
  type: { type: String, enum: ["featured"], default: "featured" },
  status: { type: String, enum: ["pending", "active", "expired", "cancelled"], default: "pending" },
  amount: { type: Number, required: true, min: 0 },
  startsAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, required: true },
  payment: { type: Schema.Types.ObjectId, ref: "Payment", default: null }
}, { timestamps: true });

const instructorCommissionSchema = new Schema({
  instructor: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  course: { type: Schema.Types.ObjectId, ref: "Course", required: true, index: true },
  payment: { type: Schema.Types.ObjectId, ref: "Payment", required: true, unique: true },
  grossAmount: { type: Number, required: true, min: 0 },
  commissionRate: { type: Number, default: 20, min: 0, max: 100 },
  platformFee: { type: Number, default: 0, min: 0 },
  netAmount: { type: Number, required: true, min: 0 },
  status: { type: String, enum: ["pending", "paid", "cancelled"], default: "pending" }
}, { timestamps: true });

const payoutRequestSchema = new Schema({
  recipient: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  role: { type: String, enum: ["instructor", "company_owner"], required: true },
  amount: { type: Number, required: true, min: 1 },
  status: { type: String, enum: ["pending", "approved", "paid", "rejected"], default: "pending" },
  payoutMethod: { type: String, default: "bank" },
  payoutDetails: { type: Schema.Types.Mixed, default: {} },
  adminNote: { type: String, maxlength: 1000, default: "" },
  processedAt: Date
}, { timestamps: true });

const internTaskSchema = new Schema({
  application: { type: Schema.Types.ObjectId, ref: "Application", required: true, index: true },
  intern: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  company: { type: Schema.Types.ObjectId, ref: "Company", required: true, index: true },
  assignedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  description: { type: String, trim: true, maxlength: 3000, default: "" },
  dueDate: Date,
  status: { type: String, enum: ["Assigned", "Submitted", "Approved", "Rejected"], default: "Assigned" },
  submissionNote: { type: String, maxlength: 3000, default: "" },
  projectFiles: [{
    name: String,
    path: { type: String, select: false },
    mimeType: String,
    uploadedAt: { type: Date, default: Date.now }
  }],
  reviewNote: { type: String, maxlength: 3000, default: "" },
  reviewedBy: { type: Schema.Types.ObjectId, ref: "User" },
  reviewedAt: Date
}, { timestamps: true });

const attendanceSchema = new Schema({
  application: { type: Schema.Types.ObjectId, ref: "Application", required: true, index: true },
  intern: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  company: { type: Schema.Types.ObjectId, ref: "Company", required: true, index: true },
  date: { type: Date, required: true, index: true },
  status: { type: String, enum: ["Present", "Absent", "Leave", "Half Day"], required: true },
  note: { type: String, maxlength: 500, default: "" },
  markedBy: { type: Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true });

attendanceSchema.index({ application: 1, date: 1 }, { unique: true });

const evaluationSchema = new Schema({
  application: { type: Schema.Types.ObjectId, ref: "Application", required: true, unique: true, index: true },
  intern: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  company: { type: Schema.Types.ObjectId, ref: "Company", required: true, index: true },
  evaluatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  technical: { type: Number, required: true, min: 1, max: 5 },
  communication: { type: Number, required: true, min: 1, max: 5 },
  punctuality: { type: Number, required: true, min: 1, max: 5 },
  teamwork: { type: Number, required: true, min: 1, max: 5 },
  overall: { type: Number, required: true, min: 1, max: 5 },
  feedback: { type: String, maxlength: 3000, default: "" }
}, { timestamps: true });

const internshipCertificateSchema = new Schema({
  application: { type: Schema.Types.ObjectId, ref: "Application", required: true, unique: true, index: true },
  intern: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  company: { type: Schema.Types.ObjectId, ref: "Company", required: true },
  internshipTitle: { type: String, required: true },
  certificateNumber: { type: String, required: true, unique: true, index: true },
  verificationCode: { type: String, required: true, unique: true, index: true },
  issuedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  issuedAt: { type: Date, default: Date.now },
  startDate: Date,
  endDate: Date
}, { timestamps: true });

const certificateSchema = new Schema({
  type: { type: String, enum: ["course", "internship"], required: true, index: true },
  recipient: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  course: { type: Schema.Types.ObjectId, ref: "Course", default: null, index: true },
  application: { type: Schema.Types.ObjectId, ref: "Application", default: null, index: true },
  title: { type: String, required: true, trim: true },
  issuerName: { type: String, required: true, trim: true },
  certificateNumber: { type: String, required: true, unique: true, index: true },
  verificationCode: { type: String, required: true, unique: true, index: true },
  qrPayload: { type: String, required: true },
  issuedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  authorized: { type: Boolean, default: false },
  issuedAt: { type: Date, default: Date.now },
  startDate: Date,
  endDate: Date,
  revoked: { type: Boolean, default: false, index: true },
  revokedAt: Date,
  revokedBy: { type: Schema.Types.ObjectId, ref: "User" },
  revocationReason: String
}, { timestamps: true });

certificateSchema.index(
  { type: 1, course: 1, recipient: 1 },
  { unique: true, partialFilterExpression: { type: "course" } }
);

const messageSchema = new Schema({
  conversation: { type: String, required: true, index: true },
  sender: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  recipient: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  text: { type: String, required: true, trim: true, maxlength: 5000 },
  readAt: Date
}, { timestamps: true });

const supportTicketSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  subject: { type: String, required: true, trim: true, maxlength: 200 },
  category: { type: String, enum: ["account", "payment", "application", "course", "technical", "other"], default: "other" },
  message: { type: String, required: true, trim: true, maxlength: 5000 },
  status: { type: String, enum: ["open", "in-progress", "resolved", "closed"], default: "open" },
  priority: { type: String, enum: ["low", "normal", "high", "urgent"], default: "normal" },
  assignedTo: { type: Schema.Types.ObjectId, ref: "User", default: null },
  replies: [{
    sender: { type: Schema.Types.ObjectId, ref: "User", required: true },
    message: { type: String, required: true, maxlength: 5000 },
    at: { type: Date, default: Date.now }
  }]
}, { timestamps: true });

const announcementSchema = new Schema({
  author: { type: Schema.Types.ObjectId, ref: "User", required: true },
  title: { type: String, required: true, trim: true, maxlength: 200 },
  message: { type: String, required: true, trim: true, maxlength: 5000 },
  audience: { type: String, enum: ["all", "candidate", "company_owner", "company_manager", "instructor"], default: "all" },
  published: { type: Boolean, default: true },
  publishedAt: { type: Date, default: Date.now }
}, { timestamps: true });

const referralSchema = new Schema({
  referrer: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  referredUser: { type: Schema.Types.ObjectId, ref: "User", default: null },
  code: { type: String, required: true, unique: true, index: true },
  rewardStatus: { type: String, enum: ["pending", "eligible", "rewarded", "expired"], default: "pending" },
  rewardAmount: { type: Number, default: 0, min: 0 }
}, { timestamps: true });

const careerInsightSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true, index: true },
  resumeScore: { type: Number, default: 0, min: 0, max: 100 },
  keywordScore: { type: Number, default: 0, min: 0, max: 100 },
  missingKeywords: [String],
  matchedKeywords: [String],
  recommendedJobIds: [{ type: Schema.Types.ObjectId, ref: "Job" }],
  recommendedCourseIds: [{ type: Schema.Types.ObjectId, ref: "Course" }],
  careerGuidance: [String],
  interviewPreparation: [String],
  searchSuggestions: [String],
  advancedAnalytics: { type: Schema.Types.Mixed, default: {} }
}, { timestamps: true });

const notificationSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: "User" },
  title: String,
  message: String,
  type: String,
  read: { type: Boolean, default: false }
}, { timestamps: true });

const auditLogSchema = new Schema({
  actor: { type: Schema.Types.ObjectId, ref: "User", required: true },
  action: { type: String, required: true, trim: true },
  entityType: { type: String, required: true, trim: true },
  entityId: { type: Schema.Types.ObjectId, default: null },
  details: { type: Schema.Types.Mixed, default: {} },
  ip: String,
  userAgent: String
}, { timestamps: true });

const websiteSettingSchema = new Schema({
  key: { type: String, required: true, unique: true, trim: true },
  value: { type: Schema.Types.Mixed, default: null },
  category: { type: String, default: "general", trim: true }
}, { timestamps: true });

module.exports = {
  User: model("User", userSchema),
  Company: model("Company", companySchema),
  CandidateProfile: model("CandidateProfile", candidateProfileSchema),
  Job: model("Job", jobSchema),
  Internship: model("Internship", internshipSchema),
  Application: model("Application", applicationSchema),
  Course: model("Course", courseSchema),
  Enrollment: model("Enrollment", enrollmentSchema),
  Payment: model("Payment", paymentSchema),
  Coupon: model("Coupon", couponSchema),
  RefundRequest: model("RefundRequest", refundRequestSchema),
  MonetizationSubscription: model("MonetizationSubscription", monetizationSubscriptionSchema),
  Promotion: model("Promotion", promotionSchema),
  InstructorCommission: model("InstructorCommission", instructorCommissionSchema),
  PayoutRequest: model("PayoutRequest", payoutRequestSchema),
  Notification: model("Notification", notificationSchema),
  CourseReview: model("CourseReview", courseReviewSchema),
  CourseWishlist: model("CourseWishlist", courseWishlistSchema),
  CourseCart: model("CourseCart", courseCartSchema),
  Message: model("Message", messageSchema),
  SupportTicket: model("SupportTicket", supportTicketSchema),
  Announcement: model("Announcement", announcementSchema),
  CourseQuiz: model("CourseQuiz", courseQuizSchema),
  QuizAttempt: model("QuizAttempt", quizAttemptSchema),
  AuditLog: model("AuditLog", auditLogSchema),
  WebsiteSetting: model("WebsiteSetting", websiteSettingSchema),
  InternTask: model("InternTask", internTaskSchema),
  Attendance: model("Attendance", attendanceSchema),
  Evaluation: model("Evaluation", evaluationSchema),
  InternshipCertificate: model("InternshipCertificate", internshipCertificateSchema),
  Certificate: model("Certificate", certificateSchema),
  Referral: model("Referral", referralSchema),
  CareerInsight: model("CareerInsight", careerInsightSchema)
};
