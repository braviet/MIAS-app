import React from 'react';

export const WelcomeScreen: React.FC<{ onStart: () => void }> = ({ onStart }) => (
  <div 
    className="min-h-screen w-full flex items-center justify-center bg-cover bg-center" 
    style={{ backgroundImage: "url('https://images.unsplash.com/photo-1487958449943-2429e8be8625?q=80&w=2070&auto=format&fit=crop')" }}
  >
    <div className="absolute inset-0 bg-black/60 backdrop-blur-sm"></div>
    <div className="relative z-10 text-center p-8 flex flex-col items-center">
      <img
        src="https://cdn.pixabay.com/photo/2017/03/19/19/29/building-2157788_960_720.png"
        alt="MIAS Architecture Logo"
        className="w-32 h-auto mb-6 drop-shadow-[0_5px_15px_rgba(0,0,0,0.4)]"
      />
      <h1 className="text-5xl sm:text-7xl font-bold tracking-wide text-slate-100 mb-4" style={{ textShadow: '0 0 25px rgba(255, 255, 255, 0.4)' }}>
        MIAS 
      </h1>
      <p className="text-slate-300 text-lg mb-10 max-w-2xl">
        Test AI generate.
      </p>
      <button
        onClick={onStart}
        className="bg-orange-600 hover:bg-orange-700 text-white font-bold py-4 px-10 rounded-lg text-xl transition-all duration-300 transform hover:scale-105 shadow-lg shadow-orange-500/30"
      >
        Bắt đầu
      </button>
    </div>
  </div>
);