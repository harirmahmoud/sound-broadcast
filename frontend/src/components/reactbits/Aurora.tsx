/**
 * React Bits-style Aurora: soft drifting gradient light field for dark canvases.
 */
export function Aurora() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 h-[520px] overflow-hidden z-0"
    >
      <div
        className="animate-aurora absolute -top-40 left-1/2 -translate-x-1/2 h-[420px] w-[900px] rounded-full opacity-30 blur-3xl"
        style={{
          background:
            'radial-gradient(circle at 30% 40%, rgba(16,185,129,0.45), transparent 55%), radial-gradient(circle at 70% 50%, rgba(99,102,241,0.45), transparent 55%), radial-gradient(circle at 50% 70%, rgba(6,182,212,0.3), transparent 60%)',
        }}
      />
    </div>
  );
}
