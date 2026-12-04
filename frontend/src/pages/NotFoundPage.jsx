import { Link } from 'react-router';

export default function NotFoundPage() {
  return (
    <div className="notice">
      <h2>Page not found</h2>
      <p><Link to="/">Back to restaurants</Link></p>
    </div>
  );
}
