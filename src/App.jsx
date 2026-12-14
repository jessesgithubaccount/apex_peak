import React from 'react';

/**
 * React application entry for the supplied ApexSolutions website.
 * The supplied page contains a large, self-contained production bundle and
 * its own interactive components. It is hosted as a same-origin document so
 * its existing navigation, forms, animations and responsive behavior remain
 * intact while the site is served by the React/Vite application.
 */
export default function App() {
  return (
    <main className="site-frame" aria-label="ApexSolutions website">
      <iframe
        className="site-frame__content"
        src="/legacy.html"
        title="ApexSolutions"
        allow="clipboard-write"
      />
    </main>
  );
}
