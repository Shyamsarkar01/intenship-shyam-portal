import React from "react";
import { Link } from "react-router-dom";
import PageLayout from "./PageLayout";

export default function PageNotFound() {
  return (
    <PageLayout eyebrow="404" title="Page Not Found" description="The page you requested does not exist or has moved.">
      <Link className="primary-button" to="/">Return to Homepage</Link>
    </PageLayout>
  );
}
