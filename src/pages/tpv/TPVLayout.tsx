import { Outlet } from 'react-router-dom';

export default function TPVLayout() {
  return (
    <div className="h-screen w-screen overflow-hidden bg-gray-100 flex flex-col">
      <Outlet />
    </div>
  );
}
