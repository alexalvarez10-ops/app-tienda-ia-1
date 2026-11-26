import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-beige">
      <h1 className="text-8xl font-bold text-black">404</h1>
      <p className="text-gray-500 text-lg">Página no encontrada</p>
      <Link to="/" className="btn-primary mt-4">Volver al TPV</Link>
    </div>
  );
}
