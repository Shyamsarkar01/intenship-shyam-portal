import React from "react";

export default function PageLayout({ eyebrow, title, description, children }) {
  return (
    <main className="page foundation-page">
      <div className="page-header">
        {eyebrow && <span>{eyebrow}</span>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      <div className="simple-content foundation-content">{children}</div>
    </main>
  );
}
