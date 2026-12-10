require("dotenv").config();
const mongoose = require("mongoose");
const { Company, Course, Certificate, Internship, Job, User } = require("../models");

const COUNT = 200;
const categories = [
  "Information Technology",
  "Business & Finance",
  "Design & Creative",
  "Marketing",
  "Engineering",
  "Healthcare"
];
const locations = ["Remote", "Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai", "Jaipur"];
const jobTypes = ["Full-time", "Part-time", "Remote", "Hybrid", "Contract"];
const workModes = ["Remote", "On-site", "Hybrid"];
const durations = [30, 45, 60];
const jobTemplates = [
  { title: "Junior Software Developer", skills: ["JavaScript", "Git", "Problem Solving"], category: categories[0] },
  { title: "Frontend Developer", skills: ["React", "CSS", "JavaScript"], category: categories[0] },
  { title: "Data Analyst", skills: ["SQL", "Excel", "Data Visualization"], category: categories[1] },
  { title: "UI/UX Designer", skills: ["Figma", "Prototyping", "Design Systems"], category: categories[2] },
  { title: "Digital Marketing Associate", skills: ["SEO", "Content", "Analytics"], category: categories[3] },
  { title: "Mechanical Design Associate", skills: ["CAD", "Design", "Documentation"], category: categories[4] },
  { title: "Healthcare Operations Assistant", skills: ["Communication", "Documentation", "Coordination"], category: categories[5] },
  { title: "Project Coordinator", skills: ["Planning", "Communication", "Reporting"], category: categories[1] }
];
const internshipTemplates = [
  { title: "Software Development Internship", skills: ["JavaScript", "Git", "Testing"] },
  { title: "Frontend Development Internship", skills: ["React", "HTML", "CSS"] },
  { title: "Data Analytics Internship", skills: ["SQL", "Spreadsheets", "Visualization"] },
  { title: "UI/UX Design Internship", skills: ["Figma", "Wireframing", "Prototyping"] },
  { title: "Digital Marketing Internship", skills: ["SEO", "Writing", "Analytics"] },
  { title: "Engineering Internship", skills: ["CAD", "Research", "Documentation"] },
  { title: "Healthcare Operations Internship", skills: ["Research", "Communication", "Organization"] },
  { title: "Business Operations Internship", skills: ["Research", "Reporting", "Planning"] }
];

async function publishSampleCourses() {
  const courses = await Course.collection.find({ slug: /^(demo|sample)-course-\d+$/i }).toArray();
  for (const course of courses) {
    const title = course.title.replace(/^Demo Course\b/i, "Sample Course");
    const focus = title.split(" - ").slice(1).join(" - ") || "career skills";
    await Course.collection.updateOne({ _id: course._id }, {
      $set: {
        title,
        slug: course.slug.replace(/^demo-course-/i, "sample-course-"),
        description: `Sample learning outline covering ${focus}. This generated sample is for workflow preview only and is not official Shyam Institute course material.`,
        isSample: true,
        status: "approved",
        price: 0
      },
      $unset: { isDemo: "", discountedPrice: "" }
    });
    await Certificate.updateMany({ course: course._id }, { $set: { title } });
  }
  return courses.length;
}

async function createSampleListings(owner) {
  const emails = Array.from({ length: COUNT }, (_, index) =>
    `sample-org-${String(index + 1).padStart(3, "0")}@example.invalid`
  );
  const existingCompanies = await Company.find({ email: { $in: emails } }).lean();
  const companiesByEmail = new Map(existingCompanies.map((company) => [company.email, company]));
  const newCompanies = [];
  for (let index = 0; index < COUNT; index += 1) {
    const number = index + 1;
    const email = emails[index];
    if (companiesByEmail.has(email)) continue;
    const industry = categories[index % categories.length];
    newCompanies.push({
      name: `Sample Organization ${String(number).padStart(3, "0")}`,
      email,
      industry,
      location: locations[index % locations.length],
      size: "Sample organization",
      description: "Fictional employer created only for sample browsing and workflow testing. This is not a real company and has no real vacancies.",
      owner: owner._id,
      isSample: true,
      verified: false,
      status: "approved"
    });
  }
  if (newCompanies.length) await Company.insertMany(newCompanies);

  const companies = await Company.find({ email: { $in: emails } }).select("_id email").lean();
  const companyByEmail = new Map(companies.map((company) => [company.email, company]));
  const [existingJobs, existingInternships] = await Promise.all([
    Job.find({ isSample: true }).select("company title").lean(),
    Internship.find({ isSample: true }).select("company title").lean()
  ]);
  const jobKeys = new Set(existingJobs.map((job) => `${job.company}:${job.title}`));
  const internshipKeys = new Set(existingInternships.map((internship) => `${internship.company}:${internship.title}`));
  const jobs = [];
  const internships = [];

  for (let index = 0; index < COUNT; index += 1) {
    const number = index + 1;
    const company = companyByEmail.get(emails[index]);
    if (!company) throw new Error(`Sample company ${number} could not be loaded`);
    const job = jobTemplates[index % jobTemplates.length];
    const jobTitle = `Sample ${job.title}`;
    if (!jobKeys.has(`${company._id}:${jobTitle}`)) {
      jobs.push({
        title: jobTitle,
        company: company._id,
        category: job.category,
        skills: job.skills,
        location: locations[index % locations.length],
        jobType: jobTypes[index % jobTypes.length],
        salary: "Sample range: ₹20,000–₹50,000 per month",
        experience: "Entry level",
        qualification: "Sample qualification: relevant coursework or equivalent skills",
        description: "This fictional sample role is provided for browsing and workflow testing only. It is not a real or currently available vacancy.",
        vacancies: 1,
        isSample: true,
        status: "approved"
      });
    }

    const internship = internshipTemplates[index % internshipTemplates.length];
    const internshipTitle = `Sample ${internship.title}`;
    if (!internshipKeys.has(`${company._id}:${internshipTitle}`)) {
      internships.push({
        title: internshipTitle,
        company: company._id,
        durationDays: durations[index % durations.length],
        stipend: "Sample stipend: ₹5,000–₹10,000 per month",
        workMode: workModes[index % workModes.length],
        skills: internship.skills,
        location: locations[index % locations.length],
        certificate: true,
        description: "This fictional sample internship is for workflow testing only, not a real placement. Applicants can use the platform's task-tracking workflow for practice.",
        isSample: true,
        status: "approved"
      });
    }
  }
  if (jobs.length) await Job.insertMany(jobs);
  if (internships.length) await Internship.insertMany(internships);
}

async function main() {
  await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/shree_shyam_career_hub");
  const admin = await User.findOne({ role: "super_admin", status: "active" }).select("_id").lean();
  if (!admin) throw new Error("Create an active super admin before seeding sample listings.");

  const courseCount = await publishSampleCourses();
  await createSampleListings(admin);

  const [sampleCourses, sampleCompanies, sampleJobs, sampleInternships] = await Promise.all([
    Course.countDocuments({ isSample: true, status: "approved" }),
    Company.countDocuments({ isSample: true }),
    Job.countDocuments({ isSample: true, status: "approved" }),
    Internship.countDocuments({ isSample: true, status: "approved" })
  ]);
  console.log(`Published ${courseCount} retained sample courses and confirmed ${sampleCourses} approved sample courses.`);
  console.log(`Sample content totals: ${sampleCompanies} organizations, ${sampleJobs} jobs, ${sampleInternships} internships.`);
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
