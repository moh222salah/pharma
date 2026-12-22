/** The frame arrives first; this is what sits in it while a screen's data comes back. */
export default function Loading() {
  return (
    <div className="animate-fade-up">
      <div className="mb-5 flex items-end justify-between gap-3">
        <div className="space-y-2">
          <div className="skeleton h-6 w-40" />
          <div className="skeleton h-3 w-56" />
        </div>
        <div className="skeleton h-11 w-28 rounded-xl" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-24 rounded-2xl" />)}
      </div>
      <div className="mt-4 space-y-2">
        {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="skeleton h-11 rounded-xl" />)}
      </div>
    </div>
  );
}
