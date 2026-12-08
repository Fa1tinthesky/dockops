export function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="border border-current px-1.5 font-mono text-xs leading-5">
      {children}
    </kbd>
  );
}
