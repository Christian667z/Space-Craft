import "../dashboard/dashboard.css";

export default function MarketplaceLoading() {
  return (
    <main className="dash">
      <div className="dash-body">
        <div className="skeleton-grid">
          {[0, 1, 2, 3].map((index) => (
            <div className="skeleton-card" key={index}>
              <div className="skeleton-thumb" />
              <div className="skeleton-line" />
              <div className="skeleton-line skeleton-line-short" />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
