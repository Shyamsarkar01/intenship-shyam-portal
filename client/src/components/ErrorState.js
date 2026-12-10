import React from "react";

export default function ErrorState({ title = "Something went wrong", message, onRetry }) {
  return (
    <section className="error-state" role="alert">
      <span aria-hidden="true">!</span>
      <h2>{title}</h2>
      {message && <p>{message}</p>}
      {onRetry && <button type="button" onClick={onRetry}>Try Again</button>}
    </section>
  );
}
