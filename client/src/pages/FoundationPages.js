import React from "react";
import PageLayout from "../components/PageLayout";

export function AboutPage() {
  return (
    <PageLayout eyebrow="ABOUT US" title="About Shree Shyam Career Hub" description="One trusted platform for careers, internships and professional learning.">
      <p>Shree Shyam Career Hub connects students, job seekers, companies, recruiters and instructors. Our goal is to make opportunities accessible, verifiable and easy to manage.</p>
    </PageLayout>
  );
}

export function ContactPage() {
  return (
    <PageLayout eyebrow="SUPPORT" title="Contact Us" description="We are here to help with jobs, applications and learning support.">
      <div className="contact-details">
        <p><strong>Email:</strong> support@careerhub.local</p>
        <p><strong>WhatsApp:</strong> +91 00000 00000</p>
        <p><strong>Business hours:</strong> Monday–Saturday, 9:00 AM–6:00 PM</p>
      </div>
    </PageLayout>
  );
}

export function PrivacyPage() {
  return (
    <PageLayout eyebrow="LEGAL" title="Privacy Policy" description="How we handle and protect platform information.">
      <p>We collect only information needed to operate accounts, job applications, courses and payments. Personal data is protected using authentication, authorization and secure service configuration. We do not sell user information.</p>
    </PageLayout>
  );
}

export function TermsPage() {
  return (
    <PageLayout eyebrow="LEGAL" title="Terms and Conditions" description="Rules for using Shree Shyam Career Hub.">
      <p>Users must provide accurate information and use the platform lawfully. Employers and instructors are responsible for the listings and content they publish. The platform may suspend accounts that violate its policies or security requirements.</p>
    </PageLayout>
  );
}
