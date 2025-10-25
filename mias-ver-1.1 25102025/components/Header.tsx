import React from 'react';

export const Header: React.FC = () => (
  <header className="flex flex-col items-center mb-8 text-center">
    <h1 className="text-4xl sm:text-5xl font-bold tracking-wide text-slate-100" style={{ textShadow: '0 0 20px rgba(99, 102, 241, 0.5), 0 0 5px rgba(255, 255, 255, 0.5)' }}>
      MIAS
    </h1>
    <p className="text-slate-400 mt-2 text-sm">Phát triển bởi super teams concept BRG </p>
    <p className="text-slate-400 text-sm">Sản phẩm đang trong quá trình thử nghiệm</p>
  </header>
);