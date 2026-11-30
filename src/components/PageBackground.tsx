import type { ReactNode } from 'react';

interface PageBackgroundProps {
  children: ReactNode;
}

export function PageBackground({ children }: PageBackgroundProps) {
  return (
    <div className="page-bg">
      <div className="page-bg__scene" aria-hidden="true">
        <div className="page-bg__image" />
        <div className="page-bg__shade" />
        <div className="page-bg__flames">
          <span className="flame flame--left" />
          <span className="flame flame--right" />
          <span className="flame flame--bottom-a" />
          <span className="flame flame--bottom-b" />
        </div>
      </div>
      <div className="page-bg__content">{children}</div>
    </div>
  );
}
