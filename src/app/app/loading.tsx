export default function AccountLoading() {
  return <section className="account-loading" aria-busy="true" aria-label="Loading your account"><p role="status">Loading your money space…</p><span className="skeleton-line" aria-hidden="true" /><div className="account-loading-grid" aria-hidden="true">{[1,2,3].map(id => <div className="card" key={id}><span className="skeleton-line" /><span className="skeleton-block" /></div>)}</div><div className="card" aria-hidden="true"><span className="skeleton-block" /></div></section>;
}
