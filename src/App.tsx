import { Route, Routes } from 'react-router-dom';
import { Layout } from './layouts/Layout';
import { Home } from './pages/Home';
import { Services } from './pages/Services';
import { Gallery } from './pages/Gallery';
import { About } from './pages/About';
import { ServiceArea } from './pages/ServiceArea';
import { Reviews } from './pages/Reviews';
import { Quote } from './pages/Quote';
import { LeaveReview } from './pages/LeaveReview';
import { NotFound } from './pages/NotFound';

/**
 * Routes. The router itself is provided by main.tsx (BrowserRouter) or
 * entry-server.tsx (StaticRouter, at build time), so the same tree renders in
 * both places and hydration matches. /contact is a 308 redirect to
 * /about#contact in vercel.json.
 */
export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="services" element={<Services />} />
        <Route path="gallery" element={<Gallery />} />
        <Route path="about" element={<About />} />
        <Route path="service-area" element={<ServiceArea />} />
        <Route path="reviews" element={<Reviews />} />
        <Route path="quote" element={<Quote />} />
        <Route path="leave-review" element={<LeaveReview />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
