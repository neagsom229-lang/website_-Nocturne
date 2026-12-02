import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon';
import '../styles/page-state.css';

export default function NotFound() {
  return (
    <main className="page-state" aria-labelledby="not-found-title">
      <span className="page-state__icon"><Icon name="moon" size={40} /></span>
      <h1 id="not-found-title">This room is empty.</h1>
      <p>We couldn't find that page. It might have moved or been a wrong turn.</p>
      <div className="page-state__actions">
        <Link to="/tapes" className="btn btn--primary">
          <Icon name="home" size={16} /> Back to home
        </Link>
        <Link to="/search" className="btn btn--ghost page-state__action-secondary">
          <Icon name="search" size={16} /> Search
        </Link>
      </div>
    </main>
  );
}
