interface SidebarItem {
  label: string;
  href: string;
}

interface SidebarProps {
  items: SidebarItem[];
  activeItem?: string;
  title?: string;
  onNavigate?: (href: string) => void;
}

export default function Sidebar({
  items,
  activeItem,
  title = "Navigation",
  onNavigate
}: SidebarProps) {
  return (
    <aside className="flex h-full w-64 flex-col border-r border-gray-200 bg-white">

      <div className="border-b border-gray-200 p-5">
        <h2 className="text-lg font-semibold text-gray-800">
          {title}
        </h2>
      </div>

      <nav className="flex-1 space-y-1 p-3">
        {items.map((item) => (
          <a
            key={item.href}
            href={item.href}
            aria-current={activeItem === item.href ? "page" : undefined}
            onClick={() => onNavigate?.(item.href)}
            className={`block rounded-lg px-4 py-3 text-sm font-medium transition-colors ${
              activeItem === item.href
                ? "bg-blue-600 text-white"
                : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
            }`}
          >
            {item.label}
          </a>
        ))}
      </nav>

    </aside>
  );
}