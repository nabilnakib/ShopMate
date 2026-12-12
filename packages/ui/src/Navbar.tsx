import type { ReactNode } from "react";

interface NavbarProps {
  logo?: string;
  children?: ReactNode;
  userLabel?: string;
  onMenuClick?: () => void;
}

export default function Navbar({
  logo = "ShopMate",
  children,
  userLabel,
  onMenuClick
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-gray-200 bg-white">
      <div className="flex h-16 items-center justify-between px-6">

        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onMenuClick}
            aria-label="Open navigation menu"
            className="rounded-lg p-2 text-gray-600 hover:bg-gray-100"
          >
            ☰
          </button>

          <h1 className="text-xl font-bold text-blue-600">
            {logo}
          </h1>
        </div>

        <div className="flex items-center gap-5">
          {children}

          {userLabel && (
            <span className="rounded-full bg-blue-50 px-4 py-2 text-sm font-medium text-blue-700">
              {userLabel}
            </span>
          )}
        </div>

      </div>
    </header>
  );
}