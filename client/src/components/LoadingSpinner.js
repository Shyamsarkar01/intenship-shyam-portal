import React from "react";

export default function LoadingSpinner({ label = "Loading..." }) {
  return (
    <div className="loading-state" role="status">
      <span className="spinner" aria-hidden="true"></span>
      <span>{label}</span>
    </div>
  );
}
