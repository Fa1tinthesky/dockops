// Key caps are desktop hints (DESIGN.md): a phone has no keyboard to press them on.
export function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="hidden border border-current px-1.5 font-mono text-xs leading-5 md:inline">
      {children}
    </kbd>
  );
}
