// Re-mounted on every navigation, so each page fades up into place.
export default function AppTemplate({ children }: { children: React.ReactNode }) {
  return <div className="animate-[kt-page_0.45s_cubic-bezier(0.22,1,0.36,1)_both]">{children}</div>;
}
