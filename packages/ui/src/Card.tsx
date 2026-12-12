import React from "react";

interface CardProps {
  children: React.ReactNode;
  title?: string;
  description?: string;
  className?: string;
  padding?: "small" | "medium" | "large";
  onClick?: () => void;
}

export default function Card({
  children,
  title,
  description,
  className = "",
  padding = "medium",
  onClick
}: CardProps) {

  const paddingStyles = {
    small: "p-3",
    medium: "p-5",
    large: "p-8"
  };

  return (
    <div
      onClick={onClick}
      className={`rounded-xl border border-gray-200 bg-white shadow-sm transition-shadow hover:shadow-md ${paddingStyles[padding]} ${className}`}
    >
      {title && (
        <h3 className="mb-2 text-lg font-semibold text-gray-900">
          {title}
        </h3>
      )}

      {description && (
        <p className="mb-4 text-sm text-gray-500">
          {description}
        </p>
      )}

      <div>{children}</div>
    </div>
  );
}